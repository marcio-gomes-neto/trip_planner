import { googleDirectionsUrl } from '@shared/google';
import type { DayWithActivities, TripFull } from '@shared/types';
import {
  AlarmClock,
  ArrowDownUp,
  BedDouble,
  CalendarDays,
  Copy,
  DoorOpen,
  EllipsisVertical,
  Navigation,
  RefreshCw,
  StickyNote,
  Trash2,
  WandSparkles,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { api } from '../api/client';
import { useTripAction } from '../api/hooks';
import { dayColor } from '../lib/categories';
import { formatDistance, formatMoney, formatTotals, sumByCurrency } from '../lib/format';
import { departureMin } from '../lib/schedule';
import { formatDateLong, formatDelta, formatDuration, hhmmToMin, minToHHMM } from '../lib/time';
import { useAsk, useConfirm } from './dialogs';
import { inputCls, Menu } from './ui';

interface Props {
  full: TripFull;
  day: DayWithActivities;
  index: number;
  onSelectDay: (id: number | null) => void;
}

const PREP_OPTIONS = [0, 10, 15, 20, 30, 45, 60, 75, 90, 120];

export function DayHeader({ full, day, index, onSelectDay }: Props) {
  const { trip, accommodations } = full;
  const { run } = useTripAction(trip.id);
  const ask = useAsk();
  const confirm = useConfirm();

  const [title, setTitle] = useState(day.title ?? '');
  const [wake, setWake] = useState(minToHHMM(day.wake_min));
  const [notes, setNotes] = useState(day.notes ?? '');
  const [showNotes, setShowNotes] = useState(!!day.notes);
  const [editingDate, setEditingDate] = useState(false);

  useEffect(() => setTitle(day.title ?? ''), [day.id, day.title]);
  useEffect(() => setWake(minToHHMM(day.wake_min)), [day.id, day.wake_min]);
  useEffect(() => {
    setNotes(day.notes ?? '');
    setShowNotes(!!day.notes);
  }, [day.id, day.notes]);

  const patch = (body: Record<string, unknown>) => run(() => api.patch(`/days/${day.id}`, body));
  const hotel = accommodations.find((h) => h.id === day.accommodation_id) ?? null;
  const departure = departureMin(day);
  const timed = day.activities.filter((a) => a.start_min != null).length;

  const travelMin = day.activities.reduce((s, a) => s + (a.travel_min ?? 0), 0);
  const travelM = day.activities.reduce((s, a) => s + (a.travel_distance_m ?? 0), 0);
  const costs = sumByCurrency(day.activities, trip.currency);

  async function commitWake() {
    const v = wake ? hhmmToMin(wake) : null;
    if (wake && v == null) return;
    if (v === day.wake_min) return;
    let shift = false;
    if (v != null && day.wake_min != null && timed > 0) {
      const delta = v - day.wake_min;
      const choice = await ask({
        title: 'Mudar horário de acordar',
        message: (
          <>
            De <b>{minToHHMM(day.wake_min)}</b> para <b>{minToHHMM(v)}</b> ({formatDelta(delta)}).
            <br />
            Quer deslocar também as {timed} {timed === 1 ? 'atividade' : 'atividades'} com horário deste dia?
          </>
        ),
        choices: [
          { label: 'Cancelar', value: 'cancel', variant: 'ghost' },
          { label: 'Só o despertador', value: 'only', variant: 'secondary' },
          { label: `Deslocar tudo (${formatDelta(delta)})`, value: 'all', variant: 'primary' },
        ],
      });
      if (choice == null || choice === 'cancel') {
        setWake(minToHHMM(day.wake_min));
        return;
      }
      shift = choice === 'all';
    }
    const res = await patch({ wake_min: v, shift_activities: shift });
    if (res && shift) toast.success('Despertador e atividades atualizados');
  }

  async function packDay() {
    const ok = await confirm(
      'Encaixar horários do dia',
      <>
        Recalcula o horário de <b>todas</b> as atividades em sequência, sem folgas
        {departure != null ? (
          <>
            , começando na saída às <b>{minToHHMM(departure)}</b>
          </>
        ) : (
          ', mantendo o horário da primeira atividade'
        )}
        . Usa a duração de cada atividade + o tempo de deslocamento.
      </>,
      { confirmLabel: 'Encaixar' },
    );
    if (ok) await run(() => api.post(`/days/${day.id}/pack`, {}));
  }

  async function deleteDay() {
    const ok = await confirm(
      'Excluir dia',
      `O dia ${index + 1}${day.date ? ` (${formatDateLong(day.date)})` : ''} e suas ${day.activities.length} atividades serão excluídos. Não dá para desfazer.`,
      { confirmLabel: 'Excluir', danger: true },
    );
    if (!ok) return;
    const res = await run(() => api.del(`/days/${day.id}`));
    if (res) {
      toast.success('Dia excluído');
      onSelectDay(null);
    }
  }

  async function duplicateDay() {
    const res = await run(() => api.post<{ created_id?: number }>(`/days/${day.id}/duplicate`, {}));
    if (res?.created_id) {
      toast.success('Dia duplicado');
      onSelectDay(res.created_id);
    }
  }

  const color = dayColor(index);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-start gap-3 p-4 pb-3">
        <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl text-white" style={{ background: color }}>
          <div className="text-center leading-none">
            <div className="text-[10px] font-semibold uppercase opacity-80">Dia</div>
            <div className="text-lg font-bold">{index + 1}</div>
          </div>
        </div>
        <div className="min-w-0 flex-1">
          {editingDate ? (
            <input
              type="date"
              autoFocus
              className={`${inputCls} max-w-48 py-1`}
              defaultValue={day.date ?? ''}
              onBlur={async (e) => {
                setEditingDate(false);
                const v = e.target.value || null;
                if (v !== day.date) await patch({ date: v });
              }}
              onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
            />
          ) : (
            <button type="button" onClick={() => setEditingDate(true)} className="text-left text-lg font-bold text-slate-900 hover:text-indigo-700" title="Alterar data">
              {day.date ? formatDateLong(day.date) : `Dia ${index + 1} (sem data)`}
            </button>
          )}
          <input
            className="mt-0.5 w-full rounded-md border border-transparent bg-transparent px-1 py-0.5 -ml-1 text-sm text-slate-600 placeholder:text-slate-400 hover:border-slate-200 focus:border-indigo-400 focus:bg-white focus:outline-none"
            value={title}
            placeholder="Dê um título ao dia (ex.: Centro histórico e Alfama)"
            onChange={(e) => setTitle(e.target.value)}
            onBlur={() => {
              if (title.trim() !== (day.title ?? '')) void patch({ title: title.trim() || null });
            }}
            onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          />
        </div>
        <Menu
          trigger={EllipsisVertical}
          label="Opções do dia"
          items={[
            { label: 'Encaixar horários do dia', icon: WandSparkles, onClick: packDay, hint: 'Sequência sem folgas a partir da saída' },
            { label: 'Ordenar por horário', icon: ArrowDownUp, onClick: () => void run(() => api.post(`/days/${day.id}/sort-by-time`, {})) },
            { label: 'Recalcular deslocamentos', icon: RefreshCw, onClick: () => void run(() => api.post(`/days/${day.id}/recompute-travel`, {})).then((r) => r && toast.success('Deslocamentos recalculados')) },
            {
              label: 'Usar este despertador em todos os dias',
              icon: AlarmClock,
              onClick: async () => {
                const ok = await confirm('Aplicar a todos os dias', `Definir acordar às ${minToHHMM(day.wake_min) || '—'} com ${day.prep_minutes} min de preparo em todos os dias da viagem? (As atividades não são deslocadas.)`);
                if (ok) void run(() => api.post(`/trips/${trip.id}/apply-wake`, { wake_min: day.wake_min, prep_minutes: day.prep_minutes })).then((r) => r && toast.success('Despertador aplicado a todos os dias'));
              },
            },
            'divider',
            { label: 'Alterar data', icon: CalendarDays, onClick: () => setEditingDate(true) },
            { label: showNotes ? 'Ocultar anotações' : 'Anotações do dia', icon: StickyNote, onClick: () => setShowNotes((v) => !v) },
            { label: 'Duplicar dia', icon: Copy, onClick: duplicateDay },
            'divider',
            { label: 'Excluir dia', icon: Trash2, onClick: deleteDay, danger: true },
          ]}
        />
      </div>

      <div className="grid gap-2 border-t border-slate-100 px-4 py-3 sm:grid-cols-[auto_auto_1fr] sm:items-end">
        <label className="block">
          <span className="mb-1 flex items-center gap-1 text-xs font-medium text-slate-500">
            <AlarmClock className="h-3.5 w-3.5" /> Acordar
          </span>
          <input
            type="time"
            className={`${inputCls} w-32`}
            value={wake}
            onChange={(e) => setWake(e.target.value)}
            onBlur={() => void commitWake()}
            onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-500">Para se arrumar</span>
          <select className={`${inputCls} w-36`} value={day.prep_minutes} onChange={(e) => void patch({ prep_minutes: Number(e.target.value) })}>
            {PREP_OPTIONS.map((m) => (
              <option key={m} value={m}>
                {m === 0 ? 'Saio na hora' : `${m} min`}
              </option>
            ))}
          </select>
        </label>
        <div className="flex items-center gap-2 pb-2 text-sm text-slate-600">
          <DoorOpen className="h-4 w-4 text-slate-400" />
          {departure != null ? (
            <span>
              Saída às <b className="text-slate-900">{minToHHMM(departure)}</b>
            </span>
          ) : (
            <span className="text-slate-400">Defina o horário de acordar</span>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 px-4 py-3">
        <BedDouble className="h-4 w-4 text-slate-400" />
        <span className="text-xs font-medium text-slate-500">Saindo de</span>
        <select
          className={`${inputCls} w-auto max-w-xs flex-1 py-1.5`}
          value={day.accommodation_id ?? ''}
          onChange={(e) => void patch({ accommodation_id: e.target.value ? Number(e.target.value) : null })}
        >
          <option value="">{accommodations.length ? 'Nenhuma hospedagem' : 'Cadastre hospedagens na aba Hospedagem'}</option>
          {accommodations.map((h) => (
            <option key={h.id} value={h.id}>
              {h.name}
            </option>
          ))}
        </select>
        {hotel && googleDirectionsUrl(hotel) && (
          <a href={googleDirectionsUrl(hotel)!} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline">
            <Navigation className="h-3.5 w-3.5" /> Rota até a hospedagem
          </a>
        )}
      </div>

      {showNotes && (
        <div className="border-t border-slate-100 px-4 py-3">
          <textarea
            className={inputCls}
            rows={3}
            value={notes}
            placeholder="Anotações do dia (aparecem no PDF): previsão do tempo, o que levar, lembretes…"
            onChange={(e) => setNotes(e.target.value)}
            onBlur={() => {
              if (notes.trim() !== (day.notes ?? '')) void patch({ notes: notes.trim() || null });
            }}
          />
        </div>
      )}

      {day.activities.length > 0 && (
        <div className="flex flex-wrap gap-x-4 gap-y-1 rounded-b-2xl border-t border-slate-100 bg-slate-50 px-4 py-2 text-xs text-slate-500">
          <span>
            {day.activities.length} {day.activities.length === 1 ? 'atividade' : 'atividades'}
          </span>
          {travelMin > 0 && (
            <span>
              {formatDuration(travelMin)} em deslocamentos{travelM > 0 ? ` · ${formatDistance(travelM)}` : ''}
            </span>
          )}
          {costs.size > 0 && <span>Custo do dia: {formatTotals(costs)}</span>}
          {costs.size === 0 && trip.budget != null && <span>Sem custos cadastrados ({formatMoney(0, trip.currency)})</span>}
        </div>
      )}
    </div>
  );
}
