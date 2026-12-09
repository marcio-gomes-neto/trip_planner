import type { Day } from '../../../shared/types.ts';
import { all, get, insert, run, transaction, update } from '../db.ts';
import { HttpError } from '../http.ts';
import { getAccommodations, getDays, nextDayPosition, requireTrip } from '../repo.ts';
import type { TripCreate, TripUpdate } from '../schemas.ts';

const MAX_DAYS = 120;

export function addDaysISO(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function diffDays(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

const nowSql = () => new Date().toISOString().replace('T', ' ').slice(0, 19);

interface DayTemplate {
  wake_min: number | null;
  prep_minutes: number;
}

function lastDayTemplate(tripId: number): DayTemplate {
  const last = getDays(tripId).at(-1);
  return { wake_min: last?.wake_min ?? null, prep_minutes: last?.prep_minutes ?? 45 };
}

/** Garante que existe um dia para cada data do intervalo (não apaga dias existentes). */
export function ensureDaysForRange(tripId: number, start: string, end: string, tmpl?: DayTemplate): void {
  if (diffDays(start, end) > MAX_DAYS) throw new HttpError(400, `A viagem pode ter no máximo ${MAX_DAYS} dias`);
  const template = tmpl ?? lastDayTemplate(tripId);
  const existing = new Set(
    all<{ date: string }>('SELECT date FROM days WHERE trip_id = ? AND date IS NOT NULL', tripId).map((r) => r.date),
  );
  for (let d = start; d <= end; d = addDaysISO(d, 1)) {
    if (existing.has(d)) continue;
    insert('days', {
      trip_id: tripId,
      date: d,
      wake_min: template.wake_min,
      prep_minutes: template.prep_minutes,
      position: nextDayPosition(tripId),
    });
  }
}

/**
 * Preenche a hospedagem dos dias que ainda não têm uma, com base nas datas:
 * prioriza onde você acordou (check-in < dia <= check-out); senão, onde fará check-in no dia.
 * Retorna os ids dos dias alterados.
 */
export function autoAssignAccommodations(tripId: number): number[] {
  const accs = getAccommodations(tripId).filter((a) => a.check_in_date && a.check_out_date);
  if (accs.length === 0) return [];
  const days = all<Day>(
    'SELECT * FROM days WHERE trip_id = ? AND accommodation_id IS NULL AND date IS NOT NULL',
    tripId,
  );
  const changed: number[] = [];
  for (const d of days) {
    const date = d.date!;
    const wokeUp = accs.find((a) => a.check_in_date! < date && date <= a.check_out_date!);
    const arrives = accs.find((a) => a.check_in_date === date);
    const pick = wokeUp ?? arrives;
    if (pick) {
      run('UPDATE days SET accommodation_id = ? WHERE id = ?', pick.id, d.id);
      changed.push(d.id);
    }
  }
  return changed;
}

export function createTrip(input: TripCreate): number {
  const { default_wake_min, default_prep_minutes, ...fields } = input;
  if (fields.start_date && fields.end_date && fields.end_date < fields.start_date) {
    throw new HttpError(400, 'A data final deve ser igual ou posterior à data inicial');
  }
  return transaction(() => {
    const id = insert('trips', fields);
    const tmpl: DayTemplate = { wake_min: default_wake_min ?? null, prep_minutes: default_prep_minutes ?? 45 };
    if (fields.start_date) {
      ensureDaysForRange(id, fields.start_date, fields.end_date ?? fields.start_date, tmpl);
    } else {
      insert('days', { trip_id: id, position: 0, wake_min: tmpl.wake_min, prep_minutes: tmpl.prep_minutes });
    }
    return id;
  });
}

export function updateTrip(id: number, input: TripUpdate): number[] {
  const old = requireTrip(id);
  const { shift_days, ...fields } = input;
  const start = fields.start_date !== undefined ? fields.start_date : old.start_date;
  let end = fields.end_date !== undefined ? fields.end_date : old.end_date;
  if (start && end && end < start) throw new HttpError(400, 'A data final deve ser igual ou posterior à data inicial');

  return transaction(() => {
    if (shift_days && old.start_date && fields.start_date && fields.start_date !== old.start_date) {
      const delta = diffDays(old.start_date, fields.start_date);
      const mod = `${delta >= 0 ? '+' : ''}${delta} days`;
      run('UPDATE days SET date = date(date, ?) WHERE trip_id = ? AND date IS NOT NULL', mod, id);
      run('UPDATE accommodations SET check_in_date = date(check_in_date, ?) WHERE trip_id = ? AND check_in_date IS NOT NULL', mod, id);
      run('UPDATE accommodations SET check_out_date = date(check_out_date, ?) WHERE trip_id = ? AND check_out_date IS NOT NULL', mod, id);
      if (fields.end_date === undefined && old.end_date) {
        end = addDaysISO(old.end_date, delta);
        fields.end_date = end;
      }
    }

    // Viagem que não tinha datas: distribui as datas nos dias sem data, na ordem atual.
    if (!old.start_date && start) {
      const undated = getDays(id).filter((d) => !d.date);
      const used = new Set(getDays(id).map((d) => d.date).filter(Boolean));
      let cursor = start;
      for (const d of undated) {
        while (used.has(cursor)) cursor = addDaysISO(cursor, 1);
        run('UPDATE days SET date = ? WHERE id = ?', cursor, d.id);
        used.add(cursor);
        cursor = addDaysISO(cursor, 1);
      }
      const lastUsed = [...used].sort().at(-1) as string | undefined;
      if (lastUsed && (!end || lastUsed > end)) {
        end = lastUsed;
        fields.end_date = end;
      }
    }

    update('trips', id, { ...fields, updated_at: nowSql() });
    if (start) ensureDaysForRange(id, start, end ?? start);
    return autoAssignAccommodations(id);
  });
}

/** Data sugerida para um novo dia: depois do último dia com data. */
export function suggestNextDate(tripId: number): string | null {
  const trip = requireTrip(tripId);
  const dated = getDays(tripId).filter((d) => d.date);
  if (dated.length) return addDaysISO(dated.at(-1)!.date!, 1);
  return trip.start_date;
}

export function extendTripRange(tripId: number, date: string | null): void {
  if (!date) return;
  const trip = requireTrip(tripId);
  if (trip.end_date && date > trip.end_date) update('trips', tripId, { end_date: date });
  if (trip.start_date && date < trip.start_date) update('trips', tripId, { start_date: date });
}

export function dateTaken(tripId: number, date: string, exceptDayId?: number): boolean {
  return !!get<{ id: number }>(
    'SELECT id FROM days WHERE trip_id = ? AND date = ? AND id != ?',
    tripId,
    date,
    exceptDayId ?? 0,
  );
}
