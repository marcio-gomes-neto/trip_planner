import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { googleDirectionsUrl } from '@shared/google';
import type { Activity } from '@shared/types';
import { clsx } from 'clsx';
import {
  ArrowRightLeft,
  Clock,
  Copy,
  EllipsisVertical,
  ExternalLink,
  GripVertical,
  Navigation,
  Pencil,
  Ticket,
  Trash2,
  Wallet,
  WandSparkles,
} from 'lucide-react';
import { useState } from 'react';
import { CATEGORIES } from '../lib/categories';
import { formatMoney, shortAddress } from '../lib/format';
import type { ActivityTiming } from '../lib/schedule';
import { formatDuration, formatTime, minToHHMM } from '../lib/time';
import { Chip, IconButton, Menu } from './ui';

interface Props {
  activity: Activity;
  index: number;
  timing?: ActivityTiming;
  tripCurrency: string;
  focused: boolean;
  onFocus: () => void;
  onEdit: () => void;
  onShift: () => void;
  onPackFrom: () => void;
  onDuplicate: () => void;
  onMove: () => void;
  onDelete: () => void;
}

export function ActivityCard({ activity: a, index, timing, tripCurrency, focused, onFocus, onEdit, onShift, onPackFrom, onDuplicate, onMove, onDelete }: Props) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: a.id });
  const [expanded, setExpanded] = useState(false);
  const cat = CATEGORIES[a.category];
  const route = googleDirectionsUrl(a, a.travel_mode);
  const longDesc = (a.description?.length ?? 0) > 180;

  return (
    <div
      ref={setNodeRef}
      id={`act-${a.id}`}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      onClick={onFocus}
      className={clsx(
        'group relative flex gap-2 rounded-xl border bg-white p-3 shadow-sm transition-shadow',
        focused ? 'border-indigo-300 ring-2 ring-indigo-100' : 'border-slate-200 hover:border-slate-300',
        isDragging && 'z-20 shadow-xl',
      )}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        className="-ml-1 flex w-5 shrink-0 cursor-grab touch-none items-start justify-center pt-1 text-slate-300 hover:text-slate-500 active:cursor-grabbing"
        aria-label="Arrastar para reordenar"
        onClick={(e) => e.stopPropagation()}
      >
        <GripVertical className="h-4 w-4" />
      </button>

      <div className="w-14 shrink-0 pt-0.5 text-center">
        {a.start_min != null ? (
          <>
            <div className="text-base leading-none font-bold text-slate-900 tabular-nums">{minToHHMM(a.start_min)}</div>
            {a.start_min >= 1440 && <div className="text-[10px] text-slate-400">(+1 dia)</div>}
            {a.duration_min ? <div className="mt-1 text-[11px] text-slate-500 tabular-nums">até {formatTime(a.start_min + a.duration_min)}</div> : null}
          </>
        ) : timing?.arrival != null ? (
          <div className="text-xs text-slate-400" title="Horário estimado">
            ≈ {minToHHMM(timing.arrival)}
          </div>
        ) : (
          <div className="text-xs text-slate-400">sem horário</div>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] font-bold text-white" style={{ background: cat.color }}>
            {index + 1}
          </span>
          <cat.icon className="h-3.5 w-3.5 shrink-0" style={{ color: cat.color }} />
          <span className="text-[11px] font-semibold tracking-wide uppercase" style={{ color: cat.color }}>
            {cat.label}
          </span>
          {a.duration_min ? <span className="text-[11px] text-slate-400">· {formatDuration(a.duration_min)}</span> : null}
        </div>
        <h3 className="mt-0.5 font-semibold text-slate-900">{a.title}</h3>
        {(a.place_name || a.address) && (
          <p className="truncate text-xs text-slate-500">
            {[a.place_name !== a.title ? a.place_name : null, shortAddress(a.address)].filter(Boolean).join(' · ')}
            {a.lat == null && <span className="ml-1 text-amber-600">(sem localização no mapa)</span>}
          </p>
        )}
        {a.description && (
          <p className={clsx('mt-1.5 text-sm whitespace-pre-line text-slate-600', !expanded && 'line-clamp-3')}>
            {a.description}
          </p>
        )}
        {longDesc && (
          <button type="button" className="mt-0.5 text-xs font-medium text-indigo-600" onClick={(e) => { e.stopPropagation(); setExpanded((v) => !v); }}>
            {expanded ? 'Ver menos' : 'Ver mais'}
          </button>
        )}
        {(a.cost != null || a.confirmation_code || a.url) && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {a.cost != null && <Chip icon={Wallet}>{formatMoney(a.cost, a.currency ?? tripCurrency)}</Chip>}
            {a.confirmation_code && <Chip icon={Ticket}>Reserva {a.confirmation_code}</Chip>}
            {a.url && (
              <a href={a.url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
                <Chip icon={ExternalLink} className="bg-indigo-50 text-indigo-700 hover:bg-indigo-100">
                  Link
                </Chip>
              </a>
            )}
          </div>
        )}
      </div>

      <div className="flex shrink-0 flex-col items-end gap-1" onClick={(e) => e.stopPropagation()}>
        {route && (
          <a
            href={route}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-blue-700"
            title="Abrir rota no Google Maps a partir da sua localização"
          >
            <Navigation className="h-3.5 w-3.5" /> Rota
          </a>
        )}
        <div className="flex items-center">
          <IconButton icon={Clock} label="Ajustar horário" onClick={onShift} disabled={a.start_min == null} className="disabled:opacity-30" />
          <IconButton icon={Pencil} label="Editar" onClick={onEdit} />
          <Menu
            trigger={EllipsisVertical}
            items={[
              { label: 'Editar', icon: Pencil, onClick: onEdit },
              { label: 'Adiantar / atrasar horário', icon: Clock, onClick: onShift, disabled: a.start_min == null },
              {
                label: 'Encaixar as seguintes',
                icon: WandSparkles,
                onClick: onPackFrom,
                disabled: a.start_min == null,
                hint: 'Recalcula os horários depois desta, sem folgas',
              },
              'divider',
              { label: 'Duplicar', icon: Copy, onClick: onDuplicate },
              { label: 'Mover para outro dia', icon: ArrowRightLeft, onClick: onMove },
              'divider',
              { label: 'Excluir', icon: Trash2, onClick: onDelete, danger: true },
            ]}
          />
        </div>
      </div>
    </div>
  );
}
