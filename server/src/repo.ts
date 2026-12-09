import type {
  Accommodation,
  Activity,
  ChecklistItem,
  Day,
  DayWithActivities,
  Trip,
  TripFull,
  TripSummary,
} from '../../shared/types.ts';
import { all, get, run } from './db.ts';
import { HttpError } from './http.ts';

type Row = Record<string, unknown>;

const mapActivity = (r: Row): Activity => ({
  ...(r as unknown as Activity),
  travel_manual: !!r.travel_manual,
  travel_approx: !!r.travel_approx,
});

const mapChecklist = (r: Row): ChecklistItem => ({ ...(r as unknown as ChecklistItem), done: !!r.done });

// ---------- trips ----------
export function getTrip(id: number): Trip | undefined {
  return get<Trip>('SELECT * FROM trips WHERE id = ?', id);
}

export function requireTrip(id: number): Trip {
  const t = getTrip(id);
  if (!t) throw new HttpError(404, 'Viagem não encontrada');
  return { ...t };
}

export function listTrips(): TripSummary[] {
  return all<TripSummary>(
    `SELECT t.*,
       (SELECT COUNT(*) FROM days d WHERE d.trip_id = t.id) AS day_count,
       (SELECT COUNT(*) FROM activities a JOIN days d ON d.id = a.day_id WHERE d.trip_id = t.id) AS activity_count
     FROM trips t
     ORDER BY (t.start_date IS NULL), t.start_date, t.id DESC`,
  ).map((t) => ({ ...t }));
}

// ---------- days ----------
const DAY_ORDER = 'ORDER BY (date IS NULL), date, position, id';

export function getDays(tripId: number): Day[] {
  return all<Day>(`SELECT * FROM days WHERE trip_id = ? ${DAY_ORDER}`, tripId).map((d) => ({ ...d }));
}

export function getDay(id: number): Day | undefined {
  const d = get<Day>('SELECT * FROM days WHERE id = ?', id);
  return d ? { ...d } : undefined;
}

export function requireDay(id: number): Day {
  const d = getDay(id);
  if (!d) throw new HttpError(404, 'Dia não encontrado');
  return d;
}

export function nextDayPosition(tripId: number): number {
  const r = get<{ p: number | null }>('SELECT MAX(position) AS p FROM days WHERE trip_id = ?', tripId);
  return (r?.p ?? -1) + 1;
}

// ---------- activities ----------
export function getActivities(dayId: number): Activity[] {
  return all<Row>('SELECT * FROM activities WHERE day_id = ? ORDER BY position, id', dayId).map(mapActivity);
}

export function getActivity(id: number): Activity | undefined {
  const r = get<Row>('SELECT * FROM activities WHERE id = ?', id);
  return r ? mapActivity(r) : undefined;
}

export function requireActivity(id: number): Activity {
  const a = getActivity(id);
  if (!a) throw new HttpError(404, 'Atividade não encontrada');
  return a;
}

export function nextActivityPosition(dayId: number): number {
  const r = get<{ p: number | null }>('SELECT MAX(position) AS p FROM activities WHERE day_id = ?', dayId);
  return (r?.p ?? -1) + 1;
}

export function normalizeActivityPositions(dayId: number): void {
  getActivities(dayId).forEach((a, i) => {
    if (a.position !== i) run('UPDATE activities SET position = ? WHERE id = ?', i, a.id);
  });
}

// ---------- accommodations ----------
export function getAccommodations(tripId: number): Accommodation[] {
  return all<Accommodation>(
    'SELECT * FROM accommodations WHERE trip_id = ? ORDER BY (check_in_date IS NULL), check_in_date, id',
    tripId,
  ).map((a) => ({ ...a }));
}

export function getAccommodation(id: number): Accommodation | undefined {
  const a = get<Accommodation>('SELECT * FROM accommodations WHERE id = ?', id);
  return a ? { ...a } : undefined;
}

export function requireAccommodation(id: number): Accommodation {
  const a = getAccommodation(id);
  if (!a) throw new HttpError(404, 'Hospedagem não encontrada');
  return a;
}

// ---------- checklist ----------
export function getChecklist(tripId: number): ChecklistItem[] {
  return all<Row>('SELECT * FROM checklist_items WHERE trip_id = ? ORDER BY position, id', tripId).map(mapChecklist);
}

export function requireChecklistItem(id: number): ChecklistItem {
  const r = get<Row>('SELECT * FROM checklist_items WHERE id = ?', id);
  if (!r) throw new HttpError(404, 'Item não encontrado');
  return mapChecklist(r);
}

// ---------- full ----------
export function getTripFull(id: number, createdId?: number): TripFull {
  const trip = requireTrip(id);
  const days = getDays(id);
  const acts = all<Row>(
    `SELECT a.* FROM activities a JOIN days d ON d.id = a.day_id
     WHERE d.trip_id = ? ORDER BY a.position, a.id`,
    id,
  ).map(mapActivity);
  const byDay = new Map<number, Activity[]>();
  for (const a of acts) {
    const list = byDay.get(a.day_id) ?? [];
    list.push(a);
    byDay.set(a.day_id, list);
  }
  const fullDays: DayWithActivities[] = days.map((d) => ({ ...d, activities: byDay.get(d.id) ?? [] }));
  const result: TripFull = {
    trip,
    days: fullDays,
    accommodations: getAccommodations(id),
    checklist: getChecklist(id),
  };
  if (createdId != null) result.created_id = createdId;
  return result;
}
