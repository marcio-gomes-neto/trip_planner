import type { TravelMode } from './types.ts';

export interface Destination {
  lat: number | null;
  lng: number | null;
  address?: string | null;
  place_name?: string | null;
  name?: string | null;
}

/**
 * Link do Google Maps que traça a rota da localização atual (sem "origin")
 * até o destino. No celular abre direto o app do Google Maps.
 */
export function googleDirectionsUrl(dest: Destination, mode?: TravelMode | null): string | null {
  let target: string | null = null;
  if (dest.lat != null && dest.lng != null) {
    target = `${dest.lat},${dest.lng}`;
  } else {
    const text = [dest.place_name ?? dest.name, dest.address].filter(Boolean).join(', ');
    if (text) target = text;
  }
  if (!target) return null;
  const params = new URLSearchParams({ api: '1', destination: target });
  if (mode) params.set('travelmode', mode);
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}
