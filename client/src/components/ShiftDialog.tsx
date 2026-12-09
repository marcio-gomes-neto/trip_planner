import type { Activity, DayWithActivities, TimeScope } from '@shared/types';
import { clsx } from 'clsx';
import { useState } from 'react';
import { toast } from 'sonner';
import { api } from '../api/client';
import { useTripAction } from '../api/hooks';
import { formatDelta, formatTime, hhmmToMin, minToHHMM } from '../lib/time';
import { Button, Field, inputCls, Modal } from './ui';

const STEPS = [-60, -30, -15, -5, 5, 15, 30, 60];

/** Adiantar/atrasar uma atividade — só ela ou ela e todas as seguintes. */
export function ShiftDialog({ tripId, day, activity, onClose }: { tripId: number; day: DayWithActivities; activity: Activity; onClose: () => void }) {
  const { run, pending } = useTripAction(tripId);
  const start = activity.start_min ?? 0;
  const idx = day.activities.findIndex((a) => a.id === activity.id);
  const following = day.activities.slice(idx + 1).filter((a) => a.start_min != null);
  const [delta, setDelta] = useState(0);
  const [scope, setScope] = useState<TimeScope>(following.length > 0 ? 'following' : 'one');

  async function apply() {
    if (delta === 0) return onClose();
    const res = await run(() => api.post(`/days/${day.id}/shift`, { activity_id: activity.id, delta, scope }));
    if (res) {
      toast.success(scope === 'one' ? 'Horário ajustado' : `Horários ajustados (${following.length + 1} atividades)`);
      onClose();
    }
  }

  return (
    <Modal
      title="Ajustar horário"
      size="sm"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={apply} loading={pending} disabled={delta === 0}>
            Aplicar {delta !== 0 && formatDelta(delta)}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="rounded-xl bg-slate-50 p-3 text-center">
          <div className="text-xs text-slate-500">{activity.title}</div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-slate-900">
            {minToHHMM(start)}
            {delta !== 0 && (
              <>
                <span className="mx-2 text-slate-400">→</span>
                <span className="text-indigo-600">{formatTime(Math.max(0, start + delta))}</span>
              </>
            )}
          </div>
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          {STEPS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setDelta((d) => d + s)}
              className={clsx('rounded-lg py-1.5 text-sm font-medium', s < 0 ? 'bg-amber-50 text-amber-800 hover:bg-amber-100' : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100')}
            >
              {formatDelta(s)}
            </button>
          ))}
        </div>

        <Field label="Ou escolha o novo horário">
          <input
            type="time"
            className={inputCls}
            value={minToHHMM(Math.max(0, start + delta))}
            onChange={(e) => {
              const v = hhmmToMin(e.target.value);
              if (v != null) setDelta(v - (start % 1440));
            }}
          />
        </Field>

        <div className="space-y-1.5 text-sm">
          <label className="flex items-center gap-2">
            <input type="radio" checked={scope === 'one'} onChange={() => setScope('one')} /> Só esta atividade
          </label>
          <label className={clsx('flex items-center gap-2', following.length === 0 && 'opacity-50')}>
            <input type="radio" disabled={following.length === 0} checked={scope === 'following'} onChange={() => setScope('following')} />
            Esta e todas as seguintes ({following.length} {following.length === 1 ? 'atividade' : 'atividades'})
          </label>
        </div>
      </div>
    </Modal>
  );
}
