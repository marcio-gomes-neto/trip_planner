import { Router } from 'express';
import { get, insert, run, transaction, update, type SqlInput } from '../db.ts';
import { HttpError, parseId } from '../http.ts';
import {
  getActivities,
  getDays,
  getTripFull,
  nextActivityPosition,
  nextDayPosition,
  normalizeActivityPositions,
  requireActivity,
  requireDay,
  requireTrip,
} from '../repo.ts';
import {
  activityCreate,
  activityUpdate,
  dayCreate,
  dayUpdate,
  moveSchema,
  packSchema,
  reorderSchema,
  shiftSchema,
} from '../schemas.ts';
import { packDay, recomputeTravel, shiftActivities, shiftWholeDay, sortByTime } from '../services/schedule.ts';
import {
  autoAssignAccommodations,
  dateTaken,
  extendTripRange,
  suggestNextDate,
} from '../services/trips.ts';

const router = Router();

// ================= DIAS =================

router.post('/trips/:id/days', async (req, res) => {
  const tripId = parseId(req.params.id);
  requireTrip(tripId);
  const input = dayCreate.parse(req.body ?? {});
  const date = input.date !== undefined ? input.date : suggestNextDate(tripId);
  if (date && dateTaken(tripId, date)) throw new HttpError(409, 'Já existe um dia nessa data');
  const last = getDays(tripId).at(-1);
  const { id, changed } = transaction(() => {
    const id = insert('days', {
      trip_id: tripId,
      date,
      title: input.title,
      wake_min: last?.wake_min ?? null,
      prep_minutes: last?.prep_minutes ?? 45,
      position: nextDayPosition(tripId),
    });
    extendTripRange(tripId, date);
    return { id, changed: autoAssignAccommodations(tripId) };
  });
  for (const d of changed) await recomputeTravel(d);
  res.status(201).json(getTripFull(tripId, id));
});

router.patch('/days/:id', async (req, res) => {
  const id = parseId(req.params.id);
  const day = requireDay(id);
  const { shift_activities, ...fields } = dayUpdate.parse(req.body);

  if (fields.date && fields.date !== day.date && dateTaken(day.trip_id, fields.date, id)) {
    throw new HttpError(409, 'Já existe um dia nessa data');
  }
  if (fields.accommodation_id != null) {
    const acc = get<{ trip_id: number }>('SELECT trip_id FROM accommodations WHERE id = ?', fields.accommodation_id);
    if (!acc || acc.trip_id !== day.trip_id) throw new HttpError(400, 'Hospedagem inválida');
  }

  transaction(() => {
    if (shift_activities && fields.wake_min != null && day.wake_min != null && fields.wake_min !== day.wake_min) {
      shiftWholeDay(id, fields.wake_min - day.wake_min);
    }
    update('days', id, fields);
    if (fields.date) extendTripRange(day.trip_id, fields.date);
  });

  if (fields.accommodation_id !== undefined && fields.accommodation_id !== day.accommodation_id) {
    await recomputeTravel(id);
  }
  res.json(getTripFull(day.trip_id));
});

router.delete('/days/:id', (req, res) => {
  const id = parseId(req.params.id);
  const day = requireDay(id);
  run('DELETE FROM days WHERE id = ?', id);
  res.json(getTripFull(day.trip_id));
});

router.post('/days/:id/duplicate', async (req, res) => {
  const id = parseId(req.params.id);
  const day = requireDay(id);
  const date = day.date ? suggestNextDate(day.trip_id) : null;
  const newId = transaction(() => {
    const nid = insert('days', {
      trip_id: day.trip_id,
      date,
      title: day.title ? `${day.title} (cópia)` : null,
      wake_min: day.wake_min,
      prep_minutes: day.prep_minutes,
      notes: day.notes,
      position: nextDayPosition(day.trip_id),
    });
    for (const a of getActivities(id)) {
      const { id: _id, day_id: _d, ...rest } = a;
      insert('activities', { ...rest, day_id: nid });
    }
    extendTripRange(day.trip_id, date);
    autoAssignAccommodations(day.trip_id);
    return nid;
  });
  await recomputeTravel(newId);
  res.status(201).json(getTripFull(day.trip_id, newId));
});

router.post('/days/:id/reorder', async (req, res) => {
  const id = parseId(req.params.id);
  const day = requireDay(id);
  const { ids } = reorderSchema.parse(req.body);
  const current = new Set(getActivities(id).map((a) => a.id));
  if (ids.length !== current.size || !ids.every((x) => current.has(x))) {
    throw new HttpError(400, 'Lista de atividades desatualizada, recarregue a página');
  }
  transaction(() => ids.forEach((aid, i) => run('UPDATE activities SET position = ? WHERE id = ?', i, aid)));
  await recomputeTravel(id);
  res.json(getTripFull(day.trip_id));
});

router.post('/days/:id/shift', (req, res) => {
  const id = parseId(req.params.id);
  const day = requireDay(id);
  const { activity_id, delta, scope } = shiftSchema.parse(req.body);
  shiftActivities(id, activity_id, delta, scope);
  res.json(getTripFull(day.trip_id));
});

router.post('/days/:id/pack', (req, res) => {
  const id = parseId(req.params.id);
  const day = requireDay(id);
  const { activity_id } = packSchema.parse(req.body ?? {});
  packDay(id, activity_id ?? null);
  res.json(getTripFull(day.trip_id));
});

router.post('/days/:id/sort-by-time', async (req, res) => {
  const id = parseId(req.params.id);
  const day = requireDay(id);
  sortByTime(id);
  await recomputeTravel(id);
  res.json(getTripFull(day.trip_id));
});

router.post('/days/:id/recompute-travel', async (req, res) => {
  const id = parseId(req.params.id);
  const day = requireDay(id);
  await recomputeTravel(id);
  res.json(getTripFull(day.trip_id));
});

// ================= ATIVIDADES =================

router.post('/days/:id/activities', async (req, res) => {
  const dayId = parseId(req.params.id);
  const day = requireDay(dayId);
  const { travel_min, ...rest } = activityCreate.parse(req.body);
  const id = insert('activities', {
    ...rest,
    travel_min: travel_min ?? null,
    travel_manual: travel_min != null,
    day_id: dayId,
    position: nextActivityPosition(dayId),
  });
  await recomputeTravel(dayId);
  res.status(201).json(getTripFull(day.trip_id, id));
});

router.patch('/activities/:id', async (req, res) => {
  const id = parseId(req.params.id);
  const a = requireActivity(id);
  const day = requireDay(a.day_id);
  const { time_scope, travel_min, ...fields } = activityUpdate.parse(req.body);

  transaction(() => {
    if (
      time_scope === 'following' &&
      fields.start_min != null &&
      a.start_min != null &&
      fields.start_min !== a.start_min
    ) {
      const delta = fields.start_min - a.start_min;
      const acts = getActivities(a.day_id);
      const idx = acts.findIndex((x) => x.id === a.id);
      for (const x of acts.slice(idx + 1)) {
        if (x.start_min != null) run('UPDATE activities SET start_min = ? WHERE id = ?', Math.max(0, x.start_min + delta), x.id);
      }
    }
    const patch: Record<string, SqlInput> = { ...fields };
    if (travel_min !== undefined) {
      patch.travel_min = travel_min;
      patch.travel_manual = travel_min != null;
    }
    update('activities', id, patch);
  });

  await recomputeTravel(a.day_id);
  res.json(getTripFull(day.trip_id));
});

router.delete('/activities/:id', async (req, res) => {
  const id = parseId(req.params.id);
  const a = requireActivity(id);
  const day = requireDay(a.day_id);
  transaction(() => {
    run('DELETE FROM activities WHERE id = ?', id);
    normalizeActivityPositions(a.day_id);
  });
  await recomputeTravel(a.day_id);
  res.json(getTripFull(day.trip_id));
});

router.post('/activities/:id/duplicate', async (req, res) => {
  const id = parseId(req.params.id);
  const a = requireActivity(id);
  const day = requireDay(a.day_id);
  const newId = transaction(() => {
    run('UPDATE activities SET position = position + 1 WHERE day_id = ? AND position > ?', a.day_id, a.position);
    const { id: _id, ...rest } = a;
    return insert('activities', { ...rest, title: `${a.title} (cópia)`, position: a.position + 1 });
  });
  await recomputeTravel(a.day_id);
  res.status(201).json(getTripFull(day.trip_id, newId));
});

router.post('/activities/:id/move', async (req, res) => {
  const id = parseId(req.params.id);
  const a = requireActivity(id);
  const from = requireDay(a.day_id);
  const { day_id } = moveSchema.parse(req.body);
  const to = requireDay(day_id);
  if (to.trip_id !== from.trip_id) throw new HttpError(400, 'O dia de destino é de outra viagem');
  if (to.id !== from.id) {
    transaction(() => {
      run('UPDATE activities SET day_id = ?, position = ? WHERE id = ?', to.id, nextActivityPosition(to.id), id);
      normalizeActivityPositions(from.id);
    });
    await recomputeTravel(from.id);
    await recomputeTravel(to.id);
  }
  res.json(getTripFull(from.trip_id));
});

export default router;
