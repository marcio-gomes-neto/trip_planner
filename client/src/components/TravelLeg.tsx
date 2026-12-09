import type { Activity, TravelMode } from '@shared/types';
import { TriangleAlert } from 'lucide-react';
import { TRAVEL_MODE_LIST, TRAVEL_MODES } from '../lib/categories';
import { formatDistance } from '../lib/format';
import type { ActivityTiming } from '../lib/schedule';
import { formatDuration } from '../lib/time';

/** Linha entre duas atividades: meio de transporte, tempo, distância, conflitos e folgas. */
export function TravelLeg({ activity, timing, fromHotel, onChangeMode }: { activity: Activity; timing?: ActivityTiming; fromHotel: boolean; onChangeMode: (m: TravelMode) => void }) {
  const mode = TRAVEL_MODES[activity.travel_mode];
  const hasTravel = activity.travel_min != null && activity.travel_min > 0;
  const conflict = timing?.conflict ?? 0;
  const free = timing?.free ?? 0;
  if (!hasTravel && !conflict && free < 20) return null;

  return (
    <div className="relative flex flex-wrap items-center gap-2 py-1.5 pl-11 text-xs text-slate-500">
      <span className="absolute top-0 bottom-0 left-[22px] border-l-2 border-dotted border-slate-300" />
      {hasTravel && (
        <>
          <label className="relative inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 ring-1 ring-slate-200 hover:ring-slate-300" title="Mudar meio de transporte">
            <mode.icon className="h-3.5 w-3.5" style={{ color: mode.color }} />
            <select
              value={activity.travel_mode}
              onChange={(e) => onChangeMode(e.target.value as TravelMode)}
              className="cursor-pointer appearance-none bg-transparent pr-1 text-xs text-slate-600 [field-sizing:content] focus:outline-none"
            >
              {TRAVEL_MODE_LIST.map(([id, m]) => (
                <option key={id} value={id}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>
          <span>
            {activity.travel_approx && !activity.travel_manual ? '≈ ' : ''}
            {formatDuration(activity.travel_min)}
            {activity.travel_distance_m ? ` · ${formatDistance(activity.travel_distance_m)}` : ''}
            {fromHotel ? ' desde a hospedagem' : ''}
            {activity.travel_manual ? ' (manual)' : ''}
          </span>
        </>
      )}
      {conflict > 0 && (
        <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 font-medium text-red-700">
          <TriangleAlert className="h-3 w-3" /> Chega {formatDuration(conflict)} atrasado
        </span>
      )}
      {conflict === 0 && free >= 20 && <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700">{formatDuration(free)} livres</span>}
    </div>
  );
}
