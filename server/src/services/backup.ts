import type { TripBackup } from '../../../shared/types.ts';
import { insert, transaction } from '../db.ts';
import { getTripFull } from '../repo.ts';
import { backupSchema } from '../schemas.ts';

export function exportTrip(id: number): TripBackup {
  const full = getTripFull(id);
  const { id: _id, created_at: _c, updated_at: _u, ...trip } = full.trip;
  return {
    app: 'trip-planner',
    version: 1,
    exported_at: new Date().toISOString(),
    trip,
    accommodations: full.accommodations.map(({ trip_id: _t, ...a }) => a),
    days: full.days.map(({ id: _d, trip_id: _t, activities, ...d }) => ({
      ...d,
      activities: activities.map(({ id: _a, day_id: _dd, ...a }) => a),
    })),
    checklist: full.checklist.map(({ id: _i, trip_id: _t, ...c }) => c),
  };
}

export function importTrip(raw: unknown, opts: { nameSuffix?: string } = {}): number {
  const data = backupSchema.parse(raw);
  return transaction(() => {
    const { app: _app, version: _v } = data;
    const tripId = insert('trips', { ...data.trip, name: `${data.trip.name}${opts.nameSuffix ?? ''}` });

    const accMap = new Map<number, number>();
    for (const acc of data.accommodations) {
      const { id, ...rest } = acc;
      const newId = insert('accommodations', { ...rest, trip_id: tripId });
      if (id != null) accMap.set(id, newId);
    }

    data.days.forEach((day, i) => {
      const { activities, accommodation_id, ...rest } = day;
      const dayId = insert('days', {
        ...rest,
        position: rest.position ?? i,
        trip_id: tripId,
        accommodation_id: accommodation_id != null ? (accMap.get(accommodation_id) ?? null) : null,
      });
      activities.forEach((a, j) => insert('activities', { ...a, position: a.position ?? j, day_id: dayId }));
    });

    data.checklist.forEach((c, i) => insert('checklist_items', { ...c, trip_id: tripId, position: c.position ?? i }));
    return tripId;
  });
}
