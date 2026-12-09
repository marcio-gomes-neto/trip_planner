import fs from 'node:fs';
import { Router } from 'express';
import { CLIENT_DIST, PORT } from '../config.ts';
import { run } from '../db.ts';
import { contentDisposition, HttpError, parseId, slugify } from '../http.ts';
import { getTripFull, listTrips, requireTrip } from '../repo.ts';
import { applyWake, tripCreate, tripUpdate } from '../schemas.ts';
import { exportTrip, importTrip } from '../services/backup.ts';
import { buildIcs } from '../services/ics.ts';
import { renderPdf } from '../services/pdf.ts';
import { recomputeTravel } from '../services/schedule.ts';
import { createTrip, updateTrip } from '../services/trips.ts';

const router = Router();

router.get('/trips', (_req, res) => {
  res.json(listTrips());
});

router.post('/trips', (req, res) => {
  const id = createTrip(tripCreate.parse(req.body));
  res.status(201).json(getTripFull(id));
});

router.post('/trips/import', (req, res) => {
  const id = importTrip(req.body);
  res.status(201).json({ id });
});

router.get('/trips/:id', (req, res) => {
  res.json(getTripFull(parseId(req.params.id)));
});

router.patch('/trips/:id', async (req, res) => {
  const id = parseId(req.params.id);
  const changedDays = updateTrip(id, tripUpdate.parse(req.body));
  for (const dayId of changedDays) await recomputeTravel(dayId);
  res.json(getTripFull(id));
});

router.delete('/trips/:id', (req, res) => {
  const id = parseId(req.params.id);
  requireTrip(id);
  run('DELETE FROM trips WHERE id = ?', id);
  res.status(204).end();
});

router.post('/trips/:id/duplicate', (req, res) => {
  const id = parseId(req.params.id);
  const newId = importTrip(exportTrip(id), { nameSuffix: ' (cópia)' });
  res.status(201).json({ id: newId });
});

router.post('/trips/:id/apply-wake', (req, res) => {
  const id = parseId(req.params.id);
  requireTrip(id);
  const { wake_min, prep_minutes } = applyWake.parse(req.body);
  run('UPDATE days SET wake_min = ?, prep_minutes = ? WHERE trip_id = ?', wake_min, prep_minutes, id);
  res.json(getTripFull(id));
});

router.get('/trips/:id/export', (req, res) => {
  const id = parseId(req.params.id);
  const backup = exportTrip(id);
  const date = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Disposition', contentDisposition(`backup-${slugify(backup.trip.name)}-${date}.json`));
  res.type('application/json').send(JSON.stringify(backup, null, 2));
});

router.get('/trips/:id/ics', (req, res) => {
  const id = parseId(req.params.id);
  const full = getTripFull(id);
  res.setHeader('Content-Disposition', contentDisposition(`roteiro-${slugify(full.trip.name)}.ics`));
  res.type('text/calendar; charset=utf-8').send(buildIcs(full));
});

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

function printOrigin(raw: unknown): string {
  if (typeof raw === 'string') {
    try {
      const u = new URL(raw);
      if ((u.protocol === 'http:' || u.protocol === 'https:') && LOCAL_HOSTS.has(u.hostname)) return u.origin;
    } catch {
      /* usa o padrão */
    }
  }
  return fs.existsSync(CLIENT_DIST) ? `http://localhost:${PORT}` : 'http://localhost:5173';
}

const PRINT_OPTIONS = ['maps', 'desc', 'costs', 'hotels', 'budget', 'checklist'];

router.get('/trips/:id/pdf', async (req, res) => {
  const id = parseId(req.params.id);
  const trip = requireTrip(id);
  const params = new URLSearchParams();
  for (const key of PRINT_OPTIONS) {
    const v = req.query[key];
    if (v === '0' || v === '1') params.set(key, v);
  }
  params.set('pdf', '1');
  const url = `${printOrigin(req.query.origin)}/trips/${id}/print?${params}`;
  let pdf: Uint8Array;
  try {
    pdf = await renderPdf(url);
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(500, `Falha ao gerar o PDF: ${(e as Error).message}`);
  }
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', contentDisposition(`roteiro-${slugify(trip.name)}.pdf`));
  res.send(Buffer.from(pdf));
});

export default router;
