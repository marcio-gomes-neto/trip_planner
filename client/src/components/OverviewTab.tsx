import type { TripFull } from '@shared/types';
import { clsx } from 'clsx';
import { useMemo, useState } from 'react';
import { dayColor } from '../lib/categories';
import { buildDayMapData } from '../lib/mapData';
import type { MapLine, MapMarker } from '../lib/maps';
import { formatDateShort } from '../lib/time';
import { LeafletMap } from './LeafletMap';

/** Mapa com todos os dias da viagem, cada dia com uma cor. */
export function OverviewTab({ full, onOpenDay }: { full: TripFull; onOpenDay: (id: number) => void }) {
  const [hidden, setHidden] = useState<Set<number>>(new Set());

  const { markers, lines } = useMemo(() => {
    const markers: MapMarker[] = [];
    const lines: MapLine[] = [];
    const seen = new Set<string>();
    full.days.forEach((day, i) => {
      if (hidden.has(day.id)) return;
      const hotel = full.accommodations.find((h) => h.id === day.accommodation_id) ?? null;
      const data = buildDayMapData(day.activities, hotel, { dayColor: dayColor(i), prefix: `d${day.id}-` });
      for (const m of data.markers) {
        if (seen.has(m.key)) continue;
        seen.add(m.key);
        markers.push(m);
      }
      lines.push(...data.lines);
    });
    return { markers, lines };
  }, [full, hidden]);

  const toggle = (id: number) =>
    setHidden((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const center = full.trip.dest_lat != null && full.trip.dest_lng != null ? { lat: full.trip.dest_lat, lng: full.trip.dest_lng } : null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {full.days.map((d, i) => (
          <button
            key={d.id}
            type="button"
            onClick={() => toggle(d.id)}
            onDoubleClick={() => onOpenDay(d.id)}
            title="Clique para mostrar/ocultar · duplo clique para abrir o dia"
            className={clsx(
              'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition',
              hidden.has(d.id) ? 'border-slate-200 bg-white text-slate-400' : 'border-transparent bg-white text-slate-700 shadow-sm ring-1 ring-slate-200',
            )}
          >
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: hidden.has(d.id) ? '#cbd5e1' : dayColor(i) }} />
            Dia {i + 1}
            {d.date && <span className="text-slate-400">· {formatDateShort(d.date)}</span>}
          </button>
        ))}
      </div>
      <div className="h-[calc(100vh-15rem)] min-h-[420px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <LeafletMap markers={markers} lines={lines} center={center} />
      </div>
      <p className="text-xs text-slate-500">Números = ordem das atividades em cada dia. O ícone de cama marca as hospedagens.</p>
    </div>
  );
}
