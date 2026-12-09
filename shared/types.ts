// Tipos compartilhados entre backend e frontend.

export type Category =
  | 'attraction'
  | 'museum'
  | 'food'
  | 'cafe'
  | 'nightlife'
  | 'shopping'
  | 'nature'
  | 'transport'
  | 'event'
  | 'other';

export type TravelMode = 'walking' | 'driving' | 'transit' | 'bicycling';
export type ChecklistCategory = 'packing' | 'todo';
export type TimeScope = 'one' | 'following';

export interface Trip {
  id: number;
  name: string;
  destination: string | null;
  dest_lat: number | null;
  dest_lng: number | null;
  start_date: string | null; // YYYY-MM-DD
  end_date: string | null;
  currency: string;
  budget: number | null;
  notes: string | null;
  color: string;
  created_at: string;
  updated_at: string;
}

export interface TripSummary extends Trip {
  day_count: number;
  activity_count: number;
}

export interface Accommodation {
  id: number;
  trip_id: number;
  name: string;
  address: string | null;
  lat: number | null;
  lng: number | null;
  check_in_date: string | null;
  check_in_time: string | null; // HH:MM
  check_out_date: string | null;
  check_out_time: string | null;
  confirmation_code: string | null;
  url: string | null;
  phone: string | null;
  cost: number | null;
  currency: string | null;
  notes: string | null;
}

export interface Day {
  id: number;
  trip_id: number;
  date: string | null;
  title: string | null;
  /** Horário de acordar em minutos desde 00:00 */
  wake_min: number | null;
  /** Tempo para se arrumar antes de sair */
  prep_minutes: number;
  /** Hospedagem de onde o dia começa */
  accommodation_id: number | null;
  notes: string | null;
  position: number;
}

export interface Activity {
  id: number;
  day_id: number;
  position: number;
  title: string;
  category: Category;
  /** Minutos desde 00:00 do dia (pode passar de 1440 = dia seguinte) */
  start_min: number | null;
  duration_min: number | null;
  place_name: string | null;
  address: string | null;
  lat: number | null;
  lng: number | null;
  description: string | null;
  cost: number | null;
  currency: string | null;
  confirmation_code: string | null;
  url: string | null;
  /** Como chegar até aqui, partindo do ponto anterior */
  travel_mode: TravelMode;
  travel_min: number | null;
  travel_distance_m: number | null;
  /** Polyline codificada (precisão 5) do trajeto até aqui */
  travel_geometry: string | null;
  /** true quando o tempo de deslocamento foi digitado manualmente */
  travel_manual: boolean;
  /** true quando o tempo é uma estimativa aproximada */
  travel_approx: boolean;
}

export interface ChecklistItem {
  id: number;
  trip_id: number;
  text: string;
  category: ChecklistCategory;
  done: boolean;
  position: number;
}

export interface DayWithActivities extends Day {
  activities: Activity[];
}

export interface TripFull {
  trip: Trip;
  days: DayWithActivities[];
  accommodations: Accommodation[];
  checklist: ChecklistItem[];
  /** id do registro recém-criado, quando a operação cria algo */
  created_id?: number;
}

export interface GeoResult {
  name: string;
  address: string;
  lat: number;
  lng: number;
  kind?: string | null;
}

export interface TripBackup {
  app: 'trip-planner';
  version: 1;
  exported_at: string;
  trip: Omit<Trip, 'id' | 'created_at' | 'updated_at'>;
  accommodations: Omit<Accommodation, 'trip_id'>[];
  days: (Omit<Day, 'id' | 'trip_id'> & { activities: Omit<Activity, 'id' | 'day_id'>[] })[];
  checklist: Omit<ChecklistItem, 'id' | 'trip_id'>[];
}
