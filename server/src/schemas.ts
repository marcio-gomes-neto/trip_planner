import { z } from 'zod';

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida (use AAAA-MM-DD)');
const time = z.string().regex(/^\d{2}:\d{2}$/, 'Hora inválida (use HH:MM)');
const optStr = (max = 500) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => (v === '' ? null : v));
const lat = z.number().min(-90).max(90).nullish();
const lng = z.number().min(-180).max(180).nullish();
const currency = z.string().trim().toUpperCase().length(3, 'Moeda deve ter 3 letras (ex.: BRL)');
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Cor inválida');
const money = z.number().min(0).max(1e10).nullish();
const boolish = z.union([z.boolean(), z.number()]).transform((v) => Boolean(v));

export const CATEGORIES = [
  'attraction',
  'museum',
  'food',
  'cafe',
  'nightlife',
  'shopping',
  'nature',
  'transport',
  'event',
  'other',
] as const;
export const TRAVEL_MODES = ['walking', 'driving', 'transit', 'bicycling'] as const;

const category = z.enum(CATEGORIES);
const travelMode = z.enum(TRAVEL_MODES);

// ---------- trips ----------
const tripBase = z.object({
  name: z.string().trim().min(1, 'Informe o nome da viagem').max(200),
  destination: optStr(200),
  dest_lat: lat,
  dest_lng: lng,
  start_date: date.nullish(),
  end_date: date.nullish(),
  currency,
  budget: money,
  notes: optStr(20000),
  color,
});

export const tripCreate = tripBase.extend({
  currency: currency.default('BRL'),
  color: color.default('#4f46e5'),
  default_wake_min: z.number().int().min(0).max(1439).nullish(),
  default_prep_minutes: z.number().int().min(0).max(600).nullish(),
});
export type TripCreate = z.infer<typeof tripCreate>;

export const tripUpdate = tripBase.partial().extend({ shift_days: z.boolean().optional() });
export type TripUpdate = z.infer<typeof tripUpdate>;

export const applyWake = z.object({
  wake_min: z.number().int().min(0).max(1439).nullable(),
  prep_minutes: z.number().int().min(0).max(600),
});

// ---------- days ----------
export const dayCreate = z.object({ date: date.nullish(), title: optStr(200) });

export const dayUpdate = z
  .object({
    date: date.nullable(),
    title: optStr(200),
    wake_min: z.number().int().min(0).max(1439).nullable(),
    prep_minutes: z.number().int().min(0).max(600),
    accommodation_id: z.number().int().positive().nullable(),
    notes: optStr(20000),
    shift_activities: z.boolean(),
  })
  .partial();

export const reorderSchema = z.object({ ids: z.array(z.number().int().positive()) });
export const shiftSchema = z.object({
  activity_id: z.number().int().positive(),
  delta: z.number().int().min(-1440).max(1440),
  scope: z.enum(['one', 'following']),
});
export const packSchema = z.object({ activity_id: z.number().int().positive().nullish() });

// ---------- activities ----------
const activityBase = z.object({
  title: z.string().trim().min(1, 'Informe o título da atividade').max(300),
  category,
  start_min: z.number().int().min(0).max(2880).nullish(),
  duration_min: z.number().int().min(0).max(1440).nullish(),
  place_name: optStr(300),
  address: optStr(500),
  lat,
  lng,
  description: optStr(20000),
  cost: money,
  currency: currency.nullish(),
  confirmation_code: optStr(200),
  url: optStr(2000),
  travel_mode: travelMode,
  travel_min: z.number().int().min(0).max(1440).nullish(),
});

export const activityCreate = activityBase.extend({
  category: category.default('attraction'),
  travel_mode: travelMode.default('walking'),
});

export const activityUpdate = activityBase.partial().extend({
  time_scope: z.enum(['one', 'following']).optional(),
});

export const moveSchema = z.object({ day_id: z.number().int().positive() });

// ---------- accommodations ----------
const accommodationBase = z.object({
  name: z.string().trim().min(1, 'Informe o nome da hospedagem').max(300),
  address: optStr(500),
  lat,
  lng,
  check_in_date: date.nullish(),
  check_in_time: time.nullish(),
  check_out_date: date.nullish(),
  check_out_time: time.nullish(),
  confirmation_code: optStr(200),
  url: optStr(2000),
  phone: optStr(100),
  cost: money,
  currency: currency.nullish(),
  notes: optStr(20000),
});
export const accommodationCreate = accommodationBase;
export const accommodationUpdate = accommodationBase.partial();

// ---------- checklist ----------
const checklistCategory = z.enum(['packing', 'todo']);
export const checklistCreate = z.object({
  items: z
    .array(z.object({ text: z.string().trim().min(1).max(500), category: checklistCategory.default('packing') }))
    .min(1)
    .max(300),
});
export const checklistUpdate = z
  .object({ text: z.string().trim().min(1).max(500), category: checklistCategory, done: z.boolean() })
  .partial();

// ---------- backup ----------
const backupActivity = activityBase.extend({
  category: category.catch('other'),
  travel_mode: travelMode.catch('walking'),
  position: z.number().int().optional(),
  travel_distance_m: z.number().nullish(),
  travel_geometry: z.string().nullish(),
  travel_manual: boolish.optional(),
  travel_approx: boolish.optional(),
});

export const backupSchema = z.object({
  app: z.string().optional(),
  version: z.number().optional(),
  trip: tripBase.extend({ currency: currency.catch('BRL'), color: color.catch('#4f46e5') }),
  accommodations: z.array(accommodationBase.extend({ id: z.number().optional() })).default([]),
  days: z
    .array(
      z.object({
        date: date.nullish(),
        title: optStr(200),
        wake_min: z.number().int().min(0).max(1439).nullish(),
        prep_minutes: z.number().int().min(0).max(600).optional(),
        accommodation_id: z.number().nullish(),
        notes: optStr(20000),
        position: z.number().int().optional(),
        activities: z.array(backupActivity).default([]),
      }),
    )
    .default([]),
  checklist: z
    .array(
      z.object({
        text: z.string().trim().min(1).max(500),
        category: checklistCategory.catch('packing'),
        done: boolish.optional(),
        position: z.number().int().optional(),
      }),
    )
    .default([]),
});
