import { closestCenter, DndContext, type DragEndEvent, KeyboardSensor, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { googleDirectionsUrl } from '@shared/google';
import type { Activity, DayWithActivities, TripFull } from '@shared/types';
import { BedDouble, CalendarPlus, Plus } from 'lucide-react';
import { Fragment, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { api } from '../api/client';
import { useTripAction } from '../api/hooks';
import { buildDayMapData } from '../lib/mapData';
import { analyzeDay } from '../lib/schedule';
import { formatDateShort, minToHHMM } from '../lib/time';
import { ActivityCard } from './ActivityCard';
import { ActivityForm } from './ActivityForm';
import { DayHeader } from './DayHeader';
import { useConfirm } from './dialogs';
import { LeafletMap } from './LeafletMap';
import { ShiftDialog } from './ShiftDialog';
import { TravelLeg } from './TravelLeg';
import { Button, EmptyState, Field, inputCls, Modal } from './ui';

interface Props {
  full: TripFull;
  day: DayWithActivities;
  index: number;
  onSelectDay: (id: number | null) => void;
}

export function DayView({ full, day, index, onSelectDay }: Props) {
  const { trip } = full;
  const { run } = useTripAction(trip.id);
  const confirm = useConfirm();
  const [editing, setEditing] = useState<Activity | 'new' | null>(null);
  const [shifting, setShifting] = useState<Activity | null>(null);
  const [moving, setMoving] = useState<Activity | null>(null);
  const [focusId, setFocusId] = useState<number | null>(null);

  // Ordem local para o arrastar-e-soltar responder na hora
  const [order, setOrder] = useState(() => day.activities.map((a) => a.id));
  useEffect(() => setOrder(day.activities.map((a) => a.id)), [day.activities]);
  const acts = useMemo(() => {
    const byId = new Map(day.activities.map((a) => [a.id, a]));
    return order.map((id) => byId.get(id)).filter((a): a is Activity => !!a);
  }, [order, day.activities]);

  const hotel = full.accommodations.find((h) => h.id === day.accommodation_id) ?? null;
  const timing = useMemo(() => analyzeDay(day, acts), [day, acts]);
  const mapData = useMemo(() => buildDayMapData(acts, hotel), [acts, hotel]);

  const bias = useMemo(() => {
    const withCoords = acts.filter((a) => a.lat != null && a.lng != null);
    if (withCoords.length) return { lat: withCoords.at(-1)!.lat!, lng: withCoords.at(-1)!.lng! };
    if (hotel?.lat != null && hotel.lng != null) return { lat: hotel.lat, lng: hotel.lng };
    if (trip.dest_lat != null && trip.dest_lng != null) return { lat: trip.dest_lat, lng: trip.dest_lng };
    return null;
  }, [acts, hotel, trip.dest_lat, trip.dest_lng]);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));

  function onDragEnd(e: DragEndEvent) {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const next = arrayMove(order, order.indexOf(Number(active.id)), order.indexOf(Number(over.id)));
    setOrder(next);
    void run(() => api.post(`/days/${day.id}/reorder`, { ids: next }));
  }

  function focus(id: number) {
    setFocusId(id);
  }

  function onMarkerClick(key: string) {
    const m = /a(\d+)$/.exec(key);
    if (!m) return;
    const id = Number(m[1]);
    setFocusId(id);
    document.getElementById(`act-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  async function remove(a: Activity) {
    if (await confirm('Excluir atividade', `Excluir "${a.title}"?`, { confirmLabel: 'Excluir', danger: true })) {
      const res = await run(() => api.del(`/activities/${a.id}`));
      if (res) toast.success('Atividade excluída');
    }
  }

  async function packFrom(a: Activity) {
    const ok = await confirm(
      'Encaixar as seguintes',
      `Mantém "${a.title}" às ${minToHHMM(a.start_min)} e recalcula as atividades seguintes em sequência (duração + deslocamento), sem folgas.`,
      { confirmLabel: 'Encaixar' },
    );
    if (ok) await run(() => api.post(`/days/${day.id}/pack`, { activity_id: a.id }));
  }

  const hotelRoute = hotel ? googleDirectionsUrl(hotel) : null;

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
      <div className="min-w-0 space-y-4">
        <DayHeader full={full} day={day} index={index} onSelectDay={onSelectDay} />

        {acts.length === 0 ? (
          <EmptyState
            icon={CalendarPlus}
            title="Nenhuma atividade neste dia"
            action={
              <Button variant="primary" icon={Plus} onClick={() => setEditing('new')}>
                Adicionar atividade
              </Button>
            }
          >
            Adicione lugares para visitar, refeições e passeios. Cada local aparece no mapa ao lado, com o tempo de deslocamento entre eles.
          </EmptyState>
        ) : (
          <div>
            {hotel && (
              <div className="flex items-center gap-2 px-1 pb-1 text-xs text-slate-500">
                <span className="grid h-6 w-6 place-items-center rounded-md bg-slate-900 text-white">
                  <BedDouble className="h-3.5 w-3.5" />
                </span>
                Saindo de <b className="text-slate-700">{hotel.name}</b>
              </div>
            )}
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
              <SortableContext items={order} strategy={verticalListSortingStrategy}>
                {acts.map((a, i) => {
                  const prevHasCoords = acts.slice(0, i).some((x) => x.lat != null);
                  return (
                    <Fragment key={a.id}>
                      <TravelLeg
                        activity={a}
                        timing={timing.get(a.id)}
                        fromHotel={!prevHasCoords && !!hotel}
                        onChangeMode={(mode) => void run(() => api.patch(`/activities/${a.id}`, { travel_mode: mode }))}
                      />
                      <div className={i > 0 ? 'mt-2' : undefined}>
                        <ActivityCard
                          activity={a}
                          index={i}
                          timing={timing.get(a.id)}
                          tripCurrency={trip.currency}
                          focused={focusId === a.id}
                          onFocus={() => focus(a.id)}
                          onEdit={() => setEditing(a)}
                          onShift={() => setShifting(a)}
                          onPackFrom={() => void packFrom(a)}
                          onDuplicate={() => void run(() => api.post(`/activities/${a.id}/duplicate`, {}))}
                          onMove={() => setMoving(a)}
                          onDelete={() => void remove(a)}
                        />
                      </div>
                    </Fragment>
                  );
                })}
              </SortableContext>
            </DndContext>
            {hotelRoute && (
              <div className="flex items-center gap-2 px-1 pt-3 text-xs text-slate-500">
                <span className="grid h-6 w-6 place-items-center rounded-md bg-slate-900 text-white">
                  <BedDouble className="h-3.5 w-3.5" />
                </span>
                Fim do dia ·{' '}
                <a href={hotelRoute} target="_blank" rel="noreferrer" className="font-medium text-blue-600 hover:underline">
                  rota de volta para {hotel!.name}
                </a>
              </div>
            )}
            <Button variant="subtle" icon={Plus} className="mt-4 w-full py-2.5" onClick={() => setEditing('new')}>
              Adicionar atividade
            </Button>
          </div>
        )}
      </div>

      <div className="h-[380px] lg:sticky lg:top-4 lg:h-[calc(100vh-2rem)]">
        <div className="h-full overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <LeafletMap
            markers={mapData.markers}
            lines={mapData.lines}
            center={trip.dest_lat != null && trip.dest_lng != null ? { lat: trip.dest_lat, lng: trip.dest_lng } : null}
            focusKey={focusId != null ? `a${focusId}` : null}
            onMarkerClick={onMarkerClick}
          />
        </div>
      </div>

      {editing && (
        <ActivityForm
          trip={trip}
          day={day}
          activity={editing === 'new' ? null : editing}
          bias={bias}
          onClose={() => setEditing(null)}
          onCreated={(id) => setFocusId(id)}
        />
      )}
      {shifting && <ShiftDialog tripId={trip.id} day={day} activity={shifting} onClose={() => setShifting(null)} />}
      {moving && <MoveDialog full={full} activity={moving} currentDayId={day.id} onClose={() => setMoving(null)} />}
    </div>
  );
}

function MoveDialog({ full, activity, currentDayId, onClose }: { full: TripFull; activity: Activity; currentDayId: number; onClose: () => void }) {
  const { run, pending } = useTripAction(full.trip.id);
  const options = full.days.map((d, i) => ({ id: d.id, label: `Dia ${i + 1}${d.date ? ` · ${formatDateShort(d.date)}` : ''}${d.title ? ` — ${d.title}` : ''}` }));
  const [target, setTarget] = useState(() => options.find((o) => o.id !== currentDayId)?.id ?? currentDayId);

  async function move() {
    const res = await run(() => api.post(`/activities/${activity.id}/move`, { day_id: target }));
    if (res) {
      toast.success('Atividade movida');
      onClose();
    }
  }

  return (
    <Modal
      title="Mover para outro dia"
      size="sm"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" loading={pending} disabled={target === currentDayId} onClick={move}>
            Mover
          </Button>
        </>
      }
    >
      <Field label={`Mover "${activity.title}" para`} hint="Ela entra no fim do dia escolhido, mantendo o horário.">
        <select className={inputCls} value={target} onChange={(e) => setTarget(Number(e.target.value))}>
          {options.map((o) => (
            <option key={o.id} value={o.id} disabled={o.id === currentDayId}>
              {o.label}
              {o.id === currentDayId ? ' (atual)' : ''}
            </option>
          ))}
        </select>
      </Field>
    </Modal>
  );
}
