import { Router } from 'express';
import { all, get, insert, run, transaction, update } from '../db.ts';
import { HttpError, parseId, queryNumber } from '../http.ts';
import { getTripFull, requireAccommodation, requireChecklistItem, requireTrip } from '../repo.ts';
import { accommodationCreate, accommodationUpdate, checklistCreate, checklistUpdate } from '../schemas.ts';
import { resolveGoogleLink, reverseGeocode, searchPlaces } from '../services/geocoding.ts';
import { recomputeTravel } from '../services/schedule.ts';
import { autoAssignAccommodations } from '../services/trips.ts';

const router = Router();

// ================= HOSPEDAGENS =================

function daysUsing(accommodationId: number): number[] {
  return all<{ id: number }>('SELECT id FROM days WHERE accommodation_id = ?', accommodationId).map((d) => d.id);
}

async function recomputeMany(ids: Iterable<number>) {
  for (const id of new Set(ids)) await recomputeTravel(id);
}

router.post('/trips/:id/accommodations', async (req, res) => {
  const tripId = parseId(req.params.id);
  requireTrip(tripId);
  const input = accommodationCreate.parse(req.body);
  const { id, changed } = transaction(() => {
    const id = insert('accommodations', { ...input, trip_id: tripId });
    return { id, changed: autoAssignAccommodations(tripId) };
  });
  await recomputeMany(changed);
  res.status(201).json(getTripFull(tripId, id));
});

router.patch('/accommodations/:id', async (req, res) => {
  const id = parseId(req.params.id);
  const acc = requireAccommodation(id);
  const input = accommodationUpdate.parse(req.body);
  const changed = transaction(() => {
    update('accommodations', id, input);
    return autoAssignAccommodations(acc.trip_id);
  });
  await recomputeMany([...changed, ...daysUsing(id)]);
  res.json(getTripFull(acc.trip_id));
});

router.delete('/accommodations/:id', async (req, res) => {
  const id = parseId(req.params.id);
  const acc = requireAccommodation(id);
  const affected = daysUsing(id);
  const changed = transaction(() => {
    run('DELETE FROM accommodations WHERE id = ?', id);
    return autoAssignAccommodations(acc.trip_id);
  });
  await recomputeMany([...affected, ...changed]);
  res.json(getTripFull(acc.trip_id));
});

// ================= CHECKLIST =================

router.post('/trips/:id/checklist', (req, res) => {
  const tripId = parseId(req.params.id);
  requireTrip(tripId);
  const { items } = checklistCreate.parse(req.body);
  transaction(() => {
    const r = get<{ p: number | null }>('SELECT MAX(position) AS p FROM checklist_items WHERE trip_id = ?', tripId);
    let pos = (r?.p ?? -1) + 1;
    for (const item of items) insert('checklist_items', { ...item, trip_id: tripId, position: pos++ });
  });
  res.status(201).json(getTripFull(tripId));
});

router.patch('/checklist/:id', (req, res) => {
  const id = parseId(req.params.id);
  const item = requireChecklistItem(id);
  update('checklist_items', id, checklistUpdate.parse(req.body));
  res.json(getTripFull(item.trip_id));
});

router.delete('/checklist/:id', (req, res) => {
  const id = parseId(req.params.id);
  const item = requireChecklistItem(id);
  run('DELETE FROM checklist_items WHERE id = ?', id);
  res.json(getTripFull(item.trip_id));
});

// ================= GEO =================

router.get('/geo/search', async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (q.length < 2) {
    res.json([]);
    return;
  }
  res.json(await searchPlaces(q.slice(0, 200), queryNumber(req.query.lat), queryNumber(req.query.lng)));
});

router.get('/geo/reverse', async (req, res) => {
  const lat = queryNumber(req.query.lat);
  const lng = queryNumber(req.query.lng);
  if (lat == null || lng == null) throw new HttpError(400, 'Informe lat e lng');
  res.json(await reverseGeocode(lat, lng));
});

router.post('/geo/resolve-link', async (req, res) => {
  const url = typeof req.body?.url === 'string' ? req.body.url : '';
  if (!url) throw new HttpError(400, 'Informe o link');
  res.json(await resolveGoogleLink(url));
});

export default router;
