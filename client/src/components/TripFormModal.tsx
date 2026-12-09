import type { GeoResult, Trip, TripFull } from '@shared/types';
import { clsx } from 'clsx';
import { Check, MapPin, Search } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { toast } from 'sonner';
import { api } from '../api/client';
import { CURRENCIES, parseMoney, TRIP_COLORS } from '../lib/format';
import { addDaysISO, diffDaysISO, hhmmToMin } from '../lib/time';
import { Button, Field, inputCls, Modal, Spinner } from './ui';

interface Props {
  trip?: Trip;
  onClose: () => void;
  onSaved: (full: TripFull) => void;
}

export function TripFormModal({ trip, onClose, onSaved }: Props) {
  const isEdit = !!trip;
  const [f, setF] = useState({
    name: trip?.name ?? '',
    destination: trip?.destination ?? '',
    dest_lat: trip?.dest_lat ?? null,
    dest_lng: trip?.dest_lng ?? null,
    start_date: trip?.start_date ?? '',
    end_date: trip?.end_date ?? '',
    currency: trip?.currency ?? 'BRL',
    budget: trip?.budget != null ? String(trip.budget) : '',
    color: trip?.color ?? TRIP_COLORS[0],
    notes: trip?.notes ?? '',
    wake: '07:30',
    prep: 45,
  });
  const [shiftDays, setShiftDays] = useState(true);
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }));

  const startChanged = isEdit && !!trip.start_date && !!f.start_date && f.start_date !== trip.start_date;

  function setStart(v: string) {
    setF((p) => {
      let end = p.end_date;
      if (isEdit && shiftDays && p.start_date && v && end) {
        end = addDaysISO(end, diffDaysISO(p.start_date, v));
      } else if (v && (!end || end < v)) {
        end = v;
      }
      return { ...p, start_date: v, end_date: end };
    });
  }

  const nights = f.start_date && f.end_date ? diffDaysISO(f.start_date, f.end_date) : null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!f.name.trim()) {
      toast.error('Dê um nome para a viagem');
      return;
    }
    setSaving(true);
    try {
      let { dest_lat, dest_lng } = f;
      if (f.destination.trim() && dest_lat == null) {
        // Tenta localizar o destino para centralizar mapas e melhorar as buscas.
        const r = await api.get<GeoResult[]>(`/geo/search?q=${encodeURIComponent(f.destination.trim())}`).catch(() => []);
        if (r[0]) {
          dest_lat = r[0].lat;
          dest_lng = r[0].lng;
        }
      }
      const payload = {
        name: f.name.trim(),
        destination: f.destination.trim() || null,
        dest_lat,
        dest_lng,
        start_date: f.start_date || null,
        end_date: f.end_date || f.start_date || null,
        currency: f.currency,
        budget: parseMoney(f.budget),
        color: f.color,
        notes: f.notes.trim() || null,
      };
      const full = isEdit
        ? await api.patch<TripFull>(`/trips/${trip.id}`, { ...payload, shift_days: startChanged && shiftDays })
        : await api.post<TripFull>('/trips', { ...payload, default_wake_min: hhmmToMin(f.wake), default_prep_minutes: f.prep });
      onSaved(full);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      title={isEdit ? 'Editar viagem' : 'Nova viagem'}
      onClose={onClose}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" type="submit" form="trip-form" loading={saving}>
            {isEdit ? 'Salvar' : 'Criar viagem'}
          </Button>
        </>
      }
    >
      <form id="trip-form" onSubmit={submit} className="space-y-4">
        <Field label="Nome da viagem">
          <input className={inputCls} autoFocus value={f.name} onChange={(e) => set('name', e.target.value)} placeholder="Ex.: Férias em Portugal 2027" />
        </Field>

        <DestinationField
          value={f.destination}
          located={f.dest_lat != null}
          onText={(v) => setF((p) => ({ ...p, destination: v, dest_lat: null, dest_lng: null }))}
          onPick={(r) => setF((p) => ({ ...p, destination: p.destination || r.name, dest_lat: r.lat, dest_lng: r.lng }))}
        />

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Data de ida">
            <input type="date" className={inputCls} value={f.start_date} onChange={(e) => setStart(e.target.value)} />
          </Field>
          <Field label="Data de volta" hint={nights != null ? `${nights + 1} dias · ${nights} noites` : 'Opcional — dá para planejar sem datas'}>
            <input type="date" className={inputCls} value={f.end_date} min={f.start_date || undefined} onChange={(e) => set('end_date', e.target.value)} />
          </Field>
        </div>

        {startChanged && (
          <label className="flex items-start gap-2 rounded-lg bg-indigo-50 p-3 text-sm text-indigo-900">
            <input type="checkbox" className="mt-0.5" checked={shiftDays} onChange={(e) => setShiftDays(e.target.checked)} />
            <span>
              Mover todos os dias (e hospedagens) junto com a nova data de ida.
              <span className="block text-xs text-indigo-700">Desmarque se quiser apenas acrescentar dias antes do início.</span>
            </span>
          </label>
        )}

        {!isEdit && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Horário de acordar padrão" hint="Aplicado a todos os dias; dá para mudar dia a dia.">
              <input type="time" className={inputCls} value={f.wake} onChange={(e) => set('wake', e.target.value)} />
            </Field>
            <Field label="Tempo para se arrumar">
              <select className={inputCls} value={f.prep} onChange={(e) => set('prep', Number(e.target.value))}>
                {[0, 15, 20, 30, 45, 60, 75, 90, 120].map((m) => (
                  <option key={m} value={m}>
                    {m === 0 ? 'Saio na hora' : `${m} min`}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Moeda principal">
            <select className={inputCls} value={f.currency} onChange={(e) => set('currency', e.target.value)}>
              {CURRENCIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Field>
          <Field label="Orçamento (opcional)">
            <input className={inputCls} inputMode="decimal" value={f.budget} onChange={(e) => set('budget', e.target.value)} placeholder="Ex.: 15000" />
          </Field>
        </div>

        <Field label="Cor">
          <div className="flex flex-wrap gap-2">
            {TRIP_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => set('color', c)}
                className={clsx('grid h-8 w-8 place-items-center rounded-full text-white ring-offset-2', f.color === c && 'ring-2 ring-slate-400')}
                style={{ background: c }}
                aria-label={`Cor ${c}`}
              >
                {f.color === c && <Check className="h-4 w-4" />}
              </button>
            ))}
          </div>
        </Field>

        <Field label="Anotações gerais (aparecem na capa do PDF)">
          <textarea className={inputCls} rows={3} value={f.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Telefones úteis, voos, dicas, contatos de emergência…" />
        </Field>
      </form>
    </Modal>
  );
}

function DestinationField({ value, located, onText, onPick }: { value: string; located: boolean; onText: (v: string) => void; onPick: (r: GeoResult) => void }) {
  const [results, setResults] = useState<GeoResult[] | null>(null);
  const [loading, setLoading] = useState(false);

  async function locate() {
    if (value.trim().length < 2) return;
    setLoading(true);
    try {
      setResults(await api.get<GeoResult[]>(`/geo/search?q=${encodeURIComponent(value.trim())}`));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <Field label="Destino" hint={located ? undefined : 'Usado para centralizar os mapas e priorizar as buscas perto do destino.'}>
      <div className="flex gap-2">
        <div className="relative flex-1">
          <MapPin className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            className={clsx(inputCls, 'pl-9')}
            value={value}
            onChange={(e) => {
              onText(e.target.value);
              setResults(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void locate();
              }
            }}
            placeholder="Ex.: Lisboa, Portugal"
          />
          {located && (
            <span className="absolute top-1/2 right-3 inline-flex -translate-y-1/2 items-center gap-1 text-xs font-medium text-emerald-600">
              <Check className="h-3.5 w-3.5" /> localizado
            </span>
          )}
        </div>
        {!located && (
          <Button icon={loading ? undefined : Search} onClick={locate} disabled={value.trim().length < 2}>
            {loading ? <Spinner className="h-4 w-4" /> : 'Localizar'}
          </Button>
        )}
      </div>
      {results && !located && (
        <ul className="mt-2 max-h-48 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200 bg-white">
          {results.length === 0 && <li className="px-3 py-2 text-xs text-slate-500">Nada encontrado.</li>}
          {results.map((r, i) => (
            <li key={i}>
              <button
                type="button"
                className="w-full px-3 py-2 text-left hover:bg-indigo-50"
                onClick={() => {
                  onPick(r);
                  setResults(null);
                }}
              >
                <span className="block text-sm font-medium">{r.name}</span>
                <span className="block truncate text-xs text-slate-500">{r.address}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Field>
  );
}
