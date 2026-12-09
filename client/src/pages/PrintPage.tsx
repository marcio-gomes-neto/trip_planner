import { googleDirectionsUrl } from '@shared/google';
import type { Accommodation, Activity, DayWithActivities, TripFull } from '@shared/types';
import { clsx } from 'clsx';
import {
  AlarmClock,
  BedDouble,
  CalendarDays,
  ChevronRight,
  ClipboardList,
  DoorOpen,
  ExternalLink,
  FileDown,
  MapPin,
  Navigation,
  Phone,
  Plane,
  Printer,
  StickyNote,
  Ticket,
  TriangleAlert,
  Wallet,
} from 'lucide-react';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { downloadFile } from '../api/client';
import { useTrip } from '../api/hooks';
import { LeafletMap } from '../components/LeafletMap';
import { Button } from '../components/ui';
import { CATEGORIES, dayColor, TRAVEL_MODES } from '../lib/categories';
import { formatDistance, formatMoney, formatTotals, shortAddress, sumByCurrency } from '../lib/format';
import { buildDayMapData } from '../lib/mapData';
import type { MapLine, MapMarker } from '../lib/maps';
import { analyzeDay, type ActivityTiming, dayTimeSpan, departureMin } from '../lib/schedule';
import { formatDateLong, formatDateRange, formatDateShort, formatDuration, formatTime, minToHHMM } from '../lib/time';

/*
 * Página de impressão em formato de celular (420 × 747 px por página).
 * O backend abre esta página num Chrome headless e gera o PDF;
 * aqui no navegador ela também serve como pré-visualização.
 */

const PAGE = { width: 420, height: 747, marginTop: 18, marginBottom: 22 };
/** Altura útil de cada página do PDF, em px CSS. */
const PAGE_CONTENT_H = PAGE.height - PAGE.marginTop - PAGE.marginBottom;
/** O mapa da capa encolhe (até o mínimo) para a capa caber numa página só. */
const COVER_MAP = { max: 200, min: 120, gap: 12, slack: 8 };

const PAGE_CSS = `
@page { size: ${PAGE.width}px ${PAGE.height}px; margin: ${PAGE.marginTop}px 0 ${PAGE.marginBottom}px; }
@media print {
  html, body { background: #fff !important; }
}
`;

interface Opts {
  maps: boolean;
  desc: boolean;
  costs: boolean;
  hotels: boolean;
  budget: boolean;
  checklist: boolean;
}

const gradient = (c: string) => `linear-gradient(135deg, ${c}, color-mix(in srgb, ${c} 62%, #000))`;

export default function PrintPage() {
  const id = Number(useParams().id);
  const [sp] = useSearchParams();
  const isPdf = sp.get('pdf') === '1';
  const opts: Opts = {
    maps: sp.get('maps') !== '0',
    desc: sp.get('desc') !== '0',
    costs: sp.get('costs') !== '0',
    hotels: sp.get('hotels') !== '0',
    budget: sp.get('budget') === '1',
    checklist: sp.get('checklist') === '1',
  };
  const { data, error } = useTrip(id);

  const [readyMaps, setReadyMaps] = useState<Set<string>>(() => new Set());
  const [ready, setReady] = useState(false);
  const markReady = useCallback((key: string) => setReadyMaps((s) => (s.has(key) ? s : new Set(s).add(key))), []);

  const model = useMemo(() => (data ? buildModel(data) : null), [data]);
  const expectedMaps = useMemo(() => {
    if (!model || !opts.maps) return [];
    const keys = model.overview.markers.length ? ['cover'] : [];
    for (const d of model.days) if (d.map.markers.length) keys.push(`day-${d.day.id}`);
    return keys;
  }, [model, opts.maps]);
  const mapsReady = expectedMaps.every((k) => readyMaps.has(k));

  useEffect(() => {
    if (!model || !mapsReady) return;
    let cancelled = false;
    void document.fonts.ready.then(() => setTimeout(() => !cancelled && setReady(true), 300));
    return () => {
      cancelled = true;
    };
  }, [model, mapsReady]);

  useEffect(() => {
    if (data) document.title = `Roteiro — ${data.trip.name}`;
  }, [data]);

  if (error) return <p className="p-6 text-red-600">{(error as Error).message}</p>;
  if (!data || !model) return <p className="p-6 text-slate-500">Carregando roteiro…</p>;

  const { trip } = data;

  return (
    <div data-print-root data-print-ready={ready ? 'true' : 'false'} className={clsx('min-h-screen text-slate-800', isPdf ? 'bg-white' : 'bg-slate-200 py-6 print:bg-white print:py-0')}>
      <style>{PAGE_CSS}</style>
      {!isPdf && <PreviewToolbar tripId={trip.id} search={sp} ready={ready} />}

      <article className={clsx('mx-auto w-[420px] bg-white', !isPdf && 'shadow-2xl print:shadow-none')}>
        <Cover full={data} model={model} opts={opts} onMapReady={() => markReady('cover')} />
        {model.days.map((d) => (
          <DaySection key={d.day.id} entry={d} total={model.days.length} full={data} opts={opts} onMapReady={() => markReady(`day-${d.day.id}`)} />
        ))}
        {opts.hotels && data.accommodations.length > 0 && <HotelsSection full={data} opts={opts} />}
        {opts.budget && opts.costs && <BudgetSection full={data} />}
        {opts.checklist && data.checklist.length > 0 && <ChecklistSection full={data} />}
        <footer className="px-4 pt-6 pb-2 text-center text-[10px] text-slate-400">
          Mapas © colaboradores do OpenStreetMap — Gerado em {new Date().toLocaleDateString('pt-BR')}
        </footer>
      </article>
    </div>
  );
}

// ---------------------------------------------------------------------------

interface DayEntry {
  day: DayWithActivities;
  index: number;
  color: string;
  hotel: Accommodation | null;
  timing: Map<number, ActivityTiming>;
  map: { markers: MapMarker[]; lines: MapLine[] };
}

function buildModel(full: TripFull) {
  const days: DayEntry[] = full.days.map((day, index) => {
    const hotel = full.accommodations.find((h) => h.id === day.accommodation_id) ?? null;
    return {
      day,
      index,
      color: dayColor(index),
      hotel,
      timing: analyzeDay(day, day.activities),
      map: buildDayMapData(day.activities, hotel),
    };
  });
  const markers: MapMarker[] = [];
  const lines: MapLine[] = [];
  const seen = new Set<string>();
  full.days.forEach((day, i) => {
    const hotel = full.accommodations.find((h) => h.id === day.accommodation_id) ?? null;
    const m = buildDayMapData(day.activities, hotel, { dayColor: dayColor(i), prefix: `d${day.id}-` });
    for (const mk of m.markers) {
      if (!seen.has(mk.key)) {
        seen.add(mk.key);
        markers.push(mk);
      }
    }
    lines.push(...m.lines);
  });
  return { days, overview: { markers, lines } };
}

// ---------------------------------------------------------------------------

function PreviewToolbar({ tripId, search, ready }: { tripId: number; search: URLSearchParams; ready: boolean }) {
  const [loading, setLoading] = useState(false);
  async function download() {
    setLoading(true);
    try {
      const p = new URLSearchParams(search);
      p.set('origin', window.location.origin);
      await downloadFile(`/api/trips/${tripId}/pdf?${p}`, 'roteiro.pdf');
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setLoading(false);
    }
  }
  return (
    <div className="sticky top-0 z-[1100] mx-auto mb-4 flex w-[420px] items-center gap-2 rounded-xl bg-white/95 p-2 shadow-lg backdrop-blur print:hidden">
      <span className="flex-1 pl-2 text-xs text-slate-500">{ready ? 'Pré-visualização do PDF' : 'Carregando mapas…'}</span>
      <Button size="sm" icon={Printer} onClick={() => window.print()}>
        Imprimir
      </Button>
      <Button size="sm" variant="primary" icon={FileDown} loading={loading} onClick={download}>
        Baixar PDF
      </Button>
    </div>
  );
}

function RouteButton({ href, children, variant = 'primary' }: { href: string; children: ReactNode; variant?: 'primary' | 'outline' | 'dark' }) {
  return (
    <a
      href={href}
      className={clsx(
        'flex items-center justify-center gap-2 rounded-xl py-[11px] text-[14px] font-semibold no-underline',
        variant === 'primary' && 'bg-blue-600 text-white',
        variant === 'dark' && 'bg-slate-900 text-white',
        variant === 'outline' && 'border-[1.5px] border-slate-300 text-slate-800',
      )}
    >
      {children}
    </a>
  );
}

function SectionTitle({ icon: Icon, children }: { icon: typeof MapPin; children: ReactNode }) {
  return (
    <h2 className="flex items-center gap-2 text-[18px] font-extrabold text-slate-900">
      <span className="grid h-8 w-8 place-items-center rounded-lg bg-slate-900 text-white">
        <Icon className="h-4 w-4" />
      </span>
      {children}
    </h2>
  );
}

// ---------------------------------------------------------------------------

function Cover({ full, model, opts, onMapReady }: { full: TripFull; model: ReturnType<typeof buildModel>; opts: Opts; onMapReady: () => void }) {
  const { trip } = full;
  const center = trip.dest_lat != null && trip.dest_lng != null ? { lat: trip.dest_lat, lng: trip.dest_lng } : null;
  const showMap = opts.maps && model.overview.markers.length > 0;
  const sectionRef = useRef<HTMLElement>(null);
  const mapWrapRef = useRef<HTMLDivElement>(null);
  const [mapH, setMapH] = useState<number | null>(null);

  // Mede o resto da capa (com as fontes já carregadas) e dá ao mapa o espaço que sobra na
  // primeira página. Se nem com o mapa mínimo couber (muitos dias / anotações longas), usa o
  // tamanho normal e a capa continua na página seguinte.
  useEffect(() => {
    if (!showMap) return;
    let cancelled = false;
    void document.fonts.ready.then(() => {
      const section = sectionRef.current;
      if (cancelled || !section) return;
      const mapBlock = mapWrapRef.current ? mapWrapRef.current.getBoundingClientRect().height + COVER_MAP.gap : 0;
      const rest = section.getBoundingClientRect().height - mapBlock;
      const free = Math.floor(PAGE_CONTENT_H - rest - COVER_MAP.gap - COVER_MAP.slack);
      setMapH(free >= COVER_MAP.min ? Math.min(COVER_MAP.max, free) : COVER_MAP.max);
    });
    return () => {
      cancelled = true;
    };
  }, [showMap, full, opts.hotels]);

  return (
    <section ref={sectionRef} id="indice" className="px-4">
      <div className="rounded-2xl p-4 text-white" style={{ background: gradient(trip.color) }}>
        <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.18em] text-white/80 uppercase">
          <Plane className="h-3.5 w-3.5" /> Roteiro de viagem
        </div>
        <h1 className="mt-2 text-[26px] leading-[1.1] font-extrabold">{trip.name}</h1>
        <div className="mt-2.5 space-y-1 text-[14px] text-white/95">
          {trip.destination && (
            <div className="flex items-center gap-1.5">
              <MapPin className="h-4 w-4" /> {trip.destination}
            </div>
          )}
          {trip.start_date && (
            <div className="flex items-center gap-1.5">
              <CalendarDays className="h-4 w-4" /> {formatDateRange(trip.start_date, trip.end_date)} · {model.days.length} {model.days.length === 1 ? 'dia' : 'dias'}
            </div>
          )}
        </div>
      </div>

      {showMap && mapH != null && (
        <div ref={mapWrapRef} className="mt-3 overflow-hidden rounded-xl border border-slate-200 break-inside-avoid" style={{ height: mapH }}>
          {/* key: remonta ao mudar a altura para reenquadrar os marcadores */}
          <LeafletMap key={mapH} interactive={false} markers={model.overview.markers} lines={model.overview.lines} center={center} onReady={onMapReady} />
        </div>
      )}

      <h2 className="mt-4 mb-2 text-[11px] font-bold tracking-wider text-slate-500 uppercase">Dias da viagem · toque para ir</h2>
      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
        {model.days.map(({ day, index, color }) => {
          const span = dayTimeSpan(day.activities);
          return (
            <a key={day.id} href={`#dia-${day.id}`} className="flex items-center gap-3 px-3 py-2 text-inherit no-underline break-inside-avoid">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[14px] font-bold text-white" style={{ background: color }}>
                {index + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-semibold text-slate-900">
                  {day.date ? formatDateShort(day.date) : `Dia ${index + 1}`}
                  {day.title ? ` — ${day.title}` : ''}
                </span>
                <span className="block text-[12px] text-slate-500">
                  {day.activities.length ? `${day.activities.length} ${day.activities.length === 1 ? 'atividade' : 'atividades'}` : 'Dia livre'}
                  {span.first != null ? ` · ${minToHHMM(span.first)}–${minToHHMM(span.last)}` : ''}
                </span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
            </a>
          );
        })}
        {opts.hotels && full.accommodations.length > 0 && (
          <a href="#hospedagens" className="flex items-center gap-3 px-3 py-2 text-inherit no-underline break-inside-avoid">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-slate-900 text-white">
              <BedDouble className="h-4 w-4" />
            </span>
            <span className="flex-1 text-[14px] font-semibold text-slate-900">Hospedagens e reservas</span>
            <ChevronRight className="h-4 w-4 text-slate-400" />
          </a>
        )}
      </div>

      {trip.notes && (
        <div className="mt-3 rounded-xl bg-amber-50 p-3 break-inside-avoid">
          <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-amber-800 uppercase">
            <StickyNote className="h-3.5 w-3.5" /> Anotações
          </div>
          <p className="mt-1 text-[13px] leading-relaxed whitespace-pre-line text-amber-950">{trip.notes}</p>
        </div>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------

function DaySection({ entry, total, full, opts, onMapReady }: { entry: DayEntry; total: number; full: TripFull; opts: Opts; onMapReady: () => void }) {
  const { day, index, color, hotel, timing, map } = entry;
  const departure = departureMin(day);
  const hotelRoute = hotel ? googleDirectionsUrl(hotel) : null;
  const center = full.trip.dest_lat != null && full.trip.dest_lng != null ? { lat: full.trip.dest_lat, lng: full.trip.dest_lng } : null;

  return (
    <section id={`dia-${day.id}`} className="break-before-page px-4">
      <div className="rounded-2xl p-4 text-white" style={{ background: gradient(color) }}>
        <div className="flex items-center justify-between text-[11px] font-semibold tracking-wider text-white/85 uppercase">
          <span>
            Dia {index + 1} de {total}
          </span>
          <a href="#indice" className="text-white/85 no-underline">
            ↑ Índice
          </a>
        </div>
        <div className="mt-1 text-[21px] leading-tight font-extrabold">{day.date ? formatDateLong(day.date) : `Dia ${index + 1}`}</div>
        {day.title && <div className="mt-0.5 text-[14px] text-white/95">{day.title}</div>}
      </div>

      {(day.wake_min != null || hotel) && (
        <div className="mt-2 grid grid-cols-2 gap-2">
          {day.wake_min != null && (
            <>
              <InfoTile icon={AlarmClock} label="Acordar" value={minToHHMM(day.wake_min)} />
              <InfoTile icon={DoorOpen} label="Sair" value={minToHHMM(departure)} />
            </>
          )}
        </div>
      )}

      {hotel && (
        <div className="mt-2 flex items-center gap-3 rounded-xl bg-slate-50 p-3 break-inside-avoid">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-slate-900 text-white">
            <BedDouble className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[10.5px] font-semibold tracking-wide text-slate-500 uppercase">Saindo de</div>
            <div className="truncate text-[14px] font-semibold text-slate-900">{hotel.name}</div>
          </div>
          {hotelRoute && (
            <a href={hotelRoute} className="rounded-lg bg-slate-900 px-3 py-2 text-[12px] font-semibold text-white no-underline">
              Rota
            </a>
          )}
        </div>
      )}

      {opts.maps && map.markers.length > 0 && (
        <div className="mt-3 h-[230px] overflow-hidden rounded-xl border border-slate-200 break-inside-avoid">
          <LeafletMap interactive={false} markers={map.markers} lines={map.lines} center={center} onReady={onMapReady} />
        </div>
      )}

      {day.notes && (
        <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[13px] leading-relaxed whitespace-pre-line text-amber-950 break-inside-avoid">{day.notes}</div>
      )}

      <div className="mt-3">
        {day.activities.length === 0 && <p className="rounded-xl bg-slate-50 p-4 text-center text-[14px] text-slate-500">Dia livre 🌴</p>}
        {day.activities.map((a, i) => (
          <div key={a.id}>
            <PrintLeg activity={a} timing={timing.get(a.id)} />
            <PrintActivity activity={a} n={i + 1} timing={timing.get(a.id)} opts={opts} currency={full.trip.currency} spaced={!(a.travel_min && a.travel_min > 0) && i > 0} />
          </div>
        ))}
      </div>

      {hotelRoute && day.activities.length > 0 && (
        <div className="mt-3 break-inside-avoid">
          <RouteButton href={hotelRoute} variant="outline">
            <BedDouble className="h-4 w-4" /> Voltar para {hotel!.name}
          </RouteButton>
        </div>
      )}
    </section>
  );
}

function InfoTile({ icon: Icon, label, value }: { icon: typeof AlarmClock; label: string; value: string }) {
  return (
    <div className="flex items-center gap-2.5 rounded-xl bg-slate-50 px-3 py-2.5">
      <Icon className="h-5 w-5 text-slate-500" />
      <div>
        <div className="text-[10.5px] font-semibold tracking-wide text-slate-500 uppercase">{label}</div>
        <div className="text-[18px] leading-none font-bold text-slate-900 tabular-nums">{value}</div>
      </div>
    </div>
  );
}

function PrintLeg({ activity: a, timing }: { activity: Activity; timing?: ActivityTiming }) {
  const hasTravel = a.travel_min != null && a.travel_min > 0;
  const conflict = timing?.conflict ?? 0;
  if (!hasTravel && !conflict) return null;
  const mode = TRAVEL_MODES[a.travel_mode];
  return (
    <div className="flex items-center gap-2 py-1.5 pl-[18px] text-[12px] text-slate-500 break-after-avoid">
      <span className="mr-1 h-5 border-l-2 border-dotted border-slate-300" />
      {hasTravel && (
        <>
          <mode.icon className="h-3.5 w-3.5" style={{ color: mode.color }} />
          <span>
            {a.travel_approx && !a.travel_manual ? '≈ ' : ''}
            {formatDuration(a.travel_min)} {mode.short}
            {a.travel_distance_m ? ` · ${formatDistance(a.travel_distance_m)}` : ''}
          </span>
        </>
      )}
      {conflict > 0 && (
        <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 font-semibold text-red-600">
          <TriangleAlert className="h-3 w-3" /> apertado ({formatDuration(conflict)})
        </span>
      )}
    </div>
  );
}

function PrintActivity({ activity: a, n, timing, opts, currency, spaced }: { activity: Activity; n: number; timing?: ActivityTiming; opts: Opts; currency: string; spaced: boolean }) {
  const cat = CATEGORIES[a.category];
  const route = googleDirectionsUrl(a, a.travel_mode);
  const placeLine = [a.place_name && a.place_name !== a.title ? a.place_name : null, shortAddress(a.address, 3)].filter(Boolean).join(' · ');
  const hasChips = (opts.costs && a.cost != null) || a.confirmation_code || a.url;

  return (
    <div className={clsx('rounded-xl border border-slate-200 bg-white p-3 break-inside-avoid', spaced && 'mt-2')}>
      <div className="flex gap-3">
        <div className="w-[54px] shrink-0 pt-0.5 text-center">
          {a.start_min != null ? (
            <>
              <div className="text-[18px] leading-none font-bold text-slate-900 tabular-nums">{minToHHMM(a.start_min)}</div>
              {a.start_min >= 1440 && <div className="text-[10px] text-slate-400">(+1 dia)</div>}
              {a.duration_min ? <div className="mt-1 text-[11px] text-slate-500 tabular-nums">até {formatTime(a.start_min + a.duration_min)}</div> : null}
            </>
          ) : timing?.arrival != null ? (
            <div className="text-[13px] text-slate-400">≈ {minToHHMM(timing.arrival)}</div>
          ) : (
            <div className="text-[11px] text-slate-400">livre</div>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="grid h-5 w-5 place-items-center rounded-full text-[11px] font-bold text-white" style={{ background: cat.color }}>
              {n}
            </span>
            <cat.icon className="h-3.5 w-3.5" style={{ color: cat.color }} />
            <span className="text-[10.5px] font-semibold tracking-wide uppercase" style={{ color: cat.color }}>
              {cat.label}
            </span>
            {a.duration_min ? <span className="ml-auto text-[11px] text-slate-500">{formatDuration(a.duration_min)}</span> : null}
          </div>
          <h3 className="mt-1 text-[16px] leading-snug font-bold text-slate-900">{a.title}</h3>
          {placeLine && <p className="mt-0.5 text-[12px] leading-snug text-slate-500">{placeLine}</p>}
          {opts.desc && a.description && <p className="mt-1.5 text-[13px] leading-relaxed whitespace-pre-line text-slate-700">{a.description}</p>}
          {hasChips && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {opts.costs && a.cost != null && (
                <PrintChip icon={Wallet}>{formatMoney(a.cost, a.currency ?? currency)}</PrintChip>
              )}
              {a.confirmation_code && <PrintChip icon={Ticket}>Reserva: {a.confirmation_code}</PrintChip>}
              {a.url && (
                <a href={a.url} className="no-underline">
                  <PrintChip icon={ExternalLink} className="bg-indigo-50 text-indigo-700">
                    Ingresso / site
                  </PrintChip>
                </a>
              )}
            </div>
          )}
        </div>
      </div>
      {route && (
        <div className="mt-2.5">
          <RouteButton href={route}>
            <Navigation className="h-4 w-4" /> Traçar rota no Google Maps
          </RouteButton>
        </div>
      )}
    </div>
  );
}

function PrintChip({ icon: Icon, children, className }: { icon: typeof Wallet; children: ReactNode; className?: string }) {
  return (
    <span className={clsx('inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-[3px] text-[11.5px] font-medium text-slate-700', className)}>
      <Icon className="h-3 w-3" /> {children}
    </span>
  );
}

// ---------------------------------------------------------------------------

function HotelsSection({ full, opts }: { full: TripFull; opts: Opts }) {
  return (
    <section id="hospedagens" className="break-before-page px-4">
      <SectionTitle icon={BedDouble}>Hospedagens</SectionTitle>
      {full.accommodations.map((h) => {
        const route = googleDirectionsUrl(h);
        return (
          <div key={h.id} className="mt-3 rounded-xl border border-slate-200 p-3 break-inside-avoid">
            <div className="text-[16px] font-bold text-slate-900">{h.name}</div>
            {h.address && <div className="text-[12px] text-slate-500">{shortAddress(h.address, 4)}</div>}
            <div className="mt-2 grid grid-cols-2 gap-2">
              <div className="rounded-lg bg-slate-50 p-2">
                <div className="text-[10px] font-semibold text-slate-500 uppercase">Check-in</div>
                <div className="text-[13px] font-semibold">
                  {h.check_in_date ? formatDateShort(h.check_in_date) : '—'} {h.check_in_time ?? ''}
                </div>
              </div>
              <div className="rounded-lg bg-slate-50 p-2">
                <div className="text-[10px] font-semibold text-slate-500 uppercase">Check-out</div>
                <div className="text-[13px] font-semibold">
                  {h.check_out_date ? formatDateShort(h.check_out_date) : '—'} {h.check_out_time ?? ''}
                </div>
              </div>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {h.confirmation_code && <PrintChip icon={Ticket}>Reserva: {h.confirmation_code}</PrintChip>}
              {opts.costs && h.cost != null && <PrintChip icon={Wallet}>{formatMoney(h.cost, h.currency ?? full.trip.currency)}</PrintChip>}
              {h.phone && (
                <a href={`tel:${h.phone.replace(/\s/g, '')}`} className="no-underline">
                  <PrintChip icon={Phone}>{h.phone}</PrintChip>
                </a>
              )}
              {h.url && (
                <a href={h.url} className="no-underline">
                  <PrintChip icon={ExternalLink} className="bg-indigo-50 text-indigo-700">
                    Reserva
                  </PrintChip>
                </a>
              )}
            </div>
            {h.notes && <p className="mt-2 text-[13px] leading-relaxed whitespace-pre-line text-slate-700">{h.notes}</p>}
            {route && (
              <div className="mt-2.5">
                <RouteButton href={route} variant="dark">
                  <Navigation className="h-4 w-4" /> Traçar rota no Google Maps
                </RouteButton>
              </div>
            )}
          </div>
        );
      })}
    </section>
  );
}

function BudgetSection({ full }: { full: TripFull }) {
  const cur = full.trip.currency;
  const acts = full.days.flatMap((d) => d.activities);
  const total = sumByCurrency([...acts, ...full.accommodations], cur);
  if (total.size === 0) return null;
  const lodging = sumByCurrency(full.accommodations, cur);
  const byCat = new Map<string, { label: string; color: string; items: Activity[] }>();
  for (const a of acts) {
    if (a.cost == null) continue;
    const c = CATEGORIES[a.category];
    const entry = byCat.get(a.category) ?? { label: c.label, color: c.color, items: [] };
    entry.items.push(a);
    byCat.set(a.category, entry);
  }
  return (
    <section className="break-before-page px-4">
      <SectionTitle icon={Wallet}>Orçamento</SectionTitle>
      <div className="mt-3 rounded-xl bg-slate-900 p-4 text-white">
        <div className="text-[11px] font-semibold tracking-wider text-white/70 uppercase">Total estimado</div>
        <div className="mt-1 text-[24px] font-extrabold">{formatTotals(total)}</div>
        {full.trip.budget != null && <div className="mt-1 text-[12px] text-white/80">Orçamento: {formatMoney(full.trip.budget, cur)}</div>}
      </div>
      <div className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200">
        {lodging.size > 0 && (
          <div className="flex justify-between px-3 py-2 text-[13px]">
            <span>Hospedagem</span>
            <b>{formatTotals(lodging)}</b>
          </div>
        )}
        {[...byCat.values()].map((c) => (
          <div key={c.label} className="flex justify-between px-3 py-2 text-[13px]">
            <span className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: c.color }} />
              {c.label}
            </span>
            <b>{formatTotals(sumByCurrency(c.items, cur))}</b>
          </div>
        ))}
      </div>
    </section>
  );
}

function ChecklistSection({ full }: { full: TripFull }) {
  const groups = [
    { title: 'Mala', items: full.checklist.filter((i) => i.category === 'packing') },
    { title: 'Antes de viajar', items: full.checklist.filter((i) => i.category === 'todo') },
  ].filter((g) => g.items.length);
  return (
    <section className="break-before-page px-4">
      <SectionTitle icon={ClipboardList}>Checklist</SectionTitle>
      {groups.map((g) => (
        <div key={g.title} className="mt-3">
          <h3 className="mb-1 text-[12px] font-bold tracking-wider text-slate-500 uppercase">{g.title}</h3>
          <ul className="rounded-xl border border-slate-200 px-3">
            {g.items.map((i) => (
              <li key={i.id} className="flex items-center gap-2.5 border-b border-slate-100 py-2 text-[13px] last:border-0 break-inside-avoid">
                <span className={clsx('grid h-4 w-4 place-items-center rounded border', i.done ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-slate-400')}>
                  {i.done && '✓'}
                </span>
                <span className={i.done ? 'text-slate-400 line-through' : ''}>{i.text}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
