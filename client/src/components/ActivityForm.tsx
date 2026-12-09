import type { Activity, Category, DayWithActivities, TimeScope, TravelMode, Trip } from '@shared/types';
import { clsx } from 'clsx';
import { type FormEvent, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { api } from '../api/client';
import { useTripAction } from '../api/hooks';
import { CATEGORY_LIST, TRAVEL_MODE_LIST } from '../lib/categories';
import { CURRENCIES, parseMoney } from '../lib/format';
import { analyzeDay, departureMin } from '../lib/schedule';
import { formatDelta, formatDuration, formatTime, hhmmToMin, minToHHMM } from '../lib/time';
import { PlaceField, type PlaceValue } from './PlaceField';
import { Button, Field, inputCls, Modal } from './ui';

interface Props {
  trip: Trip;
  day: DayWithActivities;
  activity: Activity | null;
  bias: { lat: number; lng: number } | null;
  onClose: () => void;
  onCreated?: (id: number) => void;
}

const DURATIONS = [30, 60, 90, 120, 180, 240];

export function ActivityForm({ trip, day, activity, bias, onClose, onCreated }: Props) {
  const { run, pending } = useTripAction(trip.id);

  const suggestedStart = useMemo(() => {
    if (activity) return activity.start_min;
    const last = day.activities.at(-1);
    const end = last ? analyzeDay(day, day.activities).get(last.id)?.end : departureMin(day);
    return end != null ? Math.ceil((end + 15) / 5) * 5 : null;
  }, [activity, day]);

  const [f, setF] = useState(() => ({
    title: activity?.title ?? '',
    category: (activity?.category ?? 'attraction') as Category,
    start: minToHHMM(suggestedStart),
    duration: activity ? (activity.duration_min != null ? String(activity.duration_min) : '') : '60',
    place: {
      place_name: activity?.place_name ?? null,
      address: activity?.address ?? null,
      lat: activity?.lat ?? null,
      lng: activity?.lng ?? null,
    } as PlaceValue,
    description: activity?.description ?? '',
    cost: activity?.cost != null ? String(activity.cost).replace('.', ',') : '',
    currency: activity?.currency ?? trip.currency,
    confirmation_code: activity?.confirmation_code ?? '',
    url: activity?.url ?? '',
    travel_mode: (activity?.travel_mode ?? day.activities.at(-1)?.travel_mode ?? 'walking') as TravelMode,
    travel_min: activity?.travel_manual && activity.travel_min != null ? String(activity.travel_min) : '',
  }));
  const [scope, setScope] = useState<TimeScope>('following');
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }));

  const startMin = f.start ? hhmmToMin(f.start) : null;
  const durationMin = f.duration.trim() ? Math.max(0, Math.round(Number(f.duration))) : null;
  const idx = activity ? day.activities.findIndex((a) => a.id === activity.id) : -1;
  const laterTimed = activity ? day.activities.slice(idx + 1).filter((a) => a.start_min != null).length : 0;
  const timeDelta = activity && activity.start_min != null && startMin != null ? startMin - activity.start_min : 0;
  const isFirst = activity ? idx === 0 : day.activities.length === 0;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!f.title.trim()) {
      toast.error('Informe um título para a atividade');
      return;
    }
    if (f.start && startMin == null) {
      toast.error('Horário inválido');
      return;
    }
    const cost = parseMoney(f.cost);
    const payload = {
      title: f.title.trim(),
      category: f.category,
      start_min: startMin,
      duration_min: durationMin != null && Number.isFinite(durationMin) ? durationMin : null,
      ...f.place,
      description: f.description.trim() || null,
      cost,
      currency: cost != null ? f.currency : null,
      confirmation_code: f.confirmation_code.trim() || null,
      url: f.url.trim() || null,
      travel_mode: f.travel_mode,
      travel_min: f.travel_min.trim() ? Math.max(0, Math.round(Number(f.travel_min))) : null,
    };

    if (activity) {
      const res = await run(() =>
        api.patch(`/activities/${activity.id}`, { ...payload, time_scope: timeDelta !== 0 && laterTimed > 0 ? scope : 'one' }),
      );
      if (res) {
        toast.success('Atividade atualizada');
        onClose();
      }
    } else {
      const res = await run(() => api.post<{ created_id?: number }>(`/days/${day.id}/activities`, payload));
      if (res) {
        toast.success('Atividade adicionada');
        if (res.created_id) onCreated?.(res.created_id);
        onClose();
      }
    }
  }

  return (
    <Modal
      title={activity ? 'Editar atividade' : 'Nova atividade'}
      onClose={onClose}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" type="submit" form="activity-form" loading={pending}>
            {activity ? 'Salvar' : 'Adicionar'}
          </Button>
        </>
      }
    >
      <form id="activity-form" onSubmit={submit} className="space-y-4">
        <Field label="O que vai fazer?">
          <input
            className={inputCls}
            value={f.title}
            autoFocus={!activity}
            onChange={(e) => set('title', e.target.value)}
            placeholder="Ex.: Visitar o Mosteiro dos Jerónimos"
          />
        </Field>

        <div>
          <span className="mb-1 block text-xs font-medium text-slate-600">Categoria</span>
          <div className="flex flex-wrap gap-1.5">
            {CATEGORY_LIST.map(([id, c]) => (
              <button
                key={id}
                type="button"
                onClick={() => set('category', id)}
                className={clsx(
                  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition',
                  f.category === id ? 'border-transparent text-white shadow-sm' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300',
                )}
                style={f.category === id ? { background: c.color } : undefined}
              >
                <c.icon className="h-3.5 w-3.5" />
                {c.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className="mb-1 block text-xs font-medium text-slate-600">Local</span>
          <PlaceField
            value={f.place}
            bias={bias}
            onChange={(p) => setF((prev) => ({ ...prev, place: p, title: prev.title || p.place_name || '' }))}
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-[140px_1fr]">
          <Field label="Início">
            <input type="time" className={inputCls} value={f.start} onChange={(e) => set('start', e.target.value)} />
          </Field>
          <Field
            label="Duração (minutos)"
            hint={startMin != null && durationMin ? `Termina às ${formatTime(startMin + durationMin)} (${formatDuration(durationMin)})` : undefined}
          >
            <div className="flex flex-wrap items-center gap-1.5">
              <input type="number" min={0} step={5} className={clsx(inputCls, 'w-24')} value={f.duration} onChange={(e) => set('duration', e.target.value)} />
              {DURATIONS.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => set('duration', String(d))}
                  className={clsx(
                    'rounded-md px-2 py-1 text-xs font-medium',
                    durationMin === d ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200',
                  )}
                >
                  {formatDuration(d)}
                </button>
              ))}
            </div>
          </Field>
        </div>

        {timeDelta !== 0 && laterTimed > 0 && (
          <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-3 text-sm">
            <div className="font-medium text-indigo-900">
              Horário alterado em {formatDelta(timeDelta)}. Como aplicar?
            </div>
            <div className="mt-2 flex flex-col gap-1.5 sm:flex-row sm:gap-4">
              <label className="flex items-center gap-2">
                <input type="radio" checked={scope === 'one'} onChange={() => setScope('one')} /> Só nesta atividade
              </label>
              <label className="flex items-center gap-2">
                <input type="radio" checked={scope === 'following'} onChange={() => setScope('following')} />
                Nesta e nas {laterTimed} seguintes ({formatDelta(timeDelta)})
              </label>
            </div>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={isFirst ? 'Como chegar (saindo da hospedagem)' : 'Como chegar (saindo da atividade anterior)'}>
            <select className={inputCls} value={f.travel_mode} onChange={(e) => set('travel_mode', e.target.value as TravelMode)}>
              {TRAVEL_MODE_LIST.map(([id, m]) => (
                <option key={id} value={id}>
                  {m.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Tempo de deslocamento (min)" hint="Deixe vazio para calcular automaticamente.">
            <input
              type="number"
              min={0}
              className={inputCls}
              value={f.travel_min}
              onChange={(e) => set('travel_min', e.target.value)}
              placeholder={activity && !activity.travel_manual && activity.travel_min != null ? `automático: ${activity.travel_min} min` : 'automático'}
            />
          </Field>
        </div>

        <Field label="Descrição / dicas">
          <textarea
            className={inputCls}
            rows={4}
            value={f.description}
            onChange={(e) => set('description', e.target.value)}
            placeholder="O que ver, o que pedir, como comprar o ingresso, onde entrar…"
          />
        </Field>

        <div className="grid gap-3 sm:grid-cols-[1fr_110px_1fr]">
          <Field label="Custo estimado">
            <input className={inputCls} inputMode="decimal" value={f.cost} onChange={(e) => set('cost', e.target.value)} placeholder="0,00" />
          </Field>
          <Field label="Moeda">
            <select className={inputCls} value={f.currency} onChange={(e) => set('currency', e.target.value)}>
              {CURRENCIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Field>
          <Field label="Código da reserva">
            <input className={inputCls} value={f.confirmation_code} onChange={(e) => set('confirmation_code', e.target.value)} placeholder="Ex.: ABC123" />
          </Field>
        </div>

        <Field label="Link (ingresso, reserva, site)">
          <input className={inputCls} value={f.url} onChange={(e) => set('url', e.target.value)} placeholder="https://…" />
        </Field>
      </form>
    </Modal>
  );
}
