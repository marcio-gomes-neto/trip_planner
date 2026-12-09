import type { TravelMode } from '../../../shared/types.ts';
import { USER_AGENT } from '../config.ts';
import { get, run } from '../db.ts';

export interface Point {
  lat: number;
  lng: number;
}

export interface Leg {
  minutes: number;
  distance_m: number;
  geometry: string | null;
  approx: boolean;
}

/**
 * Servidores OSRM públicos e gratuitos mantidos pela FOSSGIS (OpenStreetMap Alemanha),
 * com perfis separados para a pé, carro e bicicleta.
 */
const OSRM_BASE = {
  walking: 'https://routing.openstreetmap.de/routed-foot/route/v1/driving',
  driving: 'https://routing.openstreetmap.de/routed-car/route/v1/driving',
  bicycling: 'https://routing.openstreetmap.de/routed-bike/route/v1/driving',
} as const;

type RoutedMode = keyof typeof OSRM_BASE;

const SPEED_KMH: Record<TravelMode, number> = { walking: 4.5, bicycling: 14, driving: 28, transit: 18 };

function haversine(a: Point, b: Point): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function fallbackLeg(from: Point, to: Point, mode: TravelMode): Leg {
  const distance = haversine(from, to) * 1.3; // fator de desvio das ruas
  const minutes = Math.max(1, Math.ceil((distance / 1000 / SPEED_KMH[mode]) * 60)) + (mode === 'transit' ? 8 : 0);
  return { minutes, distance_m: Math.round(distance), geometry: null, approx: true };
}

async function osrmLeg(from: Point, to: Point, mode: RoutedMode): Promise<Leg | null> {
  const key = `${mode}:${from.lat.toFixed(5)},${from.lng.toFixed(5)};${to.lat.toFixed(5)},${to.lng.toFixed(5)}`;
  const cached = get<{ minutes: number; distance_m: number; geometry: string | null }>(
    'SELECT minutes, distance_m, geometry FROM route_cache WHERE key = ?',
    key,
  );
  if (cached) return { minutes: cached.minutes, distance_m: cached.distance_m, geometry: cached.geometry, approx: false };

  try {
    const url = `${OSRM_BASE[mode]}/${from.lng},${from.lat};${to.lng},${to.lat}?overview=simplified&geometries=polyline`;
    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      code: string;
      routes?: { duration: number; distance: number; geometry: string }[];
    };
    const route = data.routes?.[0];
    if (data.code !== 'Ok' || !route) return null;
    const leg: Leg = {
      minutes: Math.max(1, Math.round(route.duration / 60)),
      distance_m: Math.round(route.distance),
      geometry: route.geometry || null,
      approx: false,
    };
    run(
      'INSERT OR REPLACE INTO route_cache (key, minutes, distance_m, geometry) VALUES (?, ?, ?, ?)',
      key,
      leg.minutes,
      leg.distance_m,
      leg.geometry,
    );
    return leg;
  } catch (e) {
    console.warn('[routing] falha ao consultar OSRM:', (e as Error).message);
    return null;
  }
}

/** Estima o deslocamento entre dois pontos. Nunca lança erro: cai para uma estimativa em linha reta. */
export async function estimateLeg(from: Point, to: Point, mode: TravelMode): Promise<Leg> {
  if (haversine(from, to) < 20) return { minutes: 0, distance_m: 0, geometry: null, approx: false };

  if (mode === 'transit') {
    // Não existe API gratuita de transporte público: estimamos a partir do trajeto de carro.
    const car = (await osrmLeg(from, to, 'driving')) ?? fallbackLeg(from, to, 'driving');
    return { minutes: Math.round(car.minutes * 1.5 + 8), distance_m: car.distance_m, geometry: null, approx: true };
  }
  return (await osrmLeg(from, to, mode)) ?? fallbackLeg(from, to, mode);
}
