/*
 * Mapas gratuitos e sem chave: tiles oficiais do OpenStreetMap.
 * A política de uso permite uso pessoal leve como este; a atribuição é obrigatória.
 * Para trocar de provedor (ex.: MapTiler ou Stadia com chave), altere só estas constantes.
 */
export const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const TILE_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
export const TILE_OPTIONS = { attribution: TILE_ATTRIBUTION, maxZoom: 19 } as const;

export type LatLng = [number, number];

/** Decodifica uma polyline do Google/OSRM (precisão 5). */
export function decodePolyline(str: string, precision = 5): LatLng[] {
  const factor = 10 ** precision;
  const coords: LatLng[] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;
  while (index < str.length) {
    for (const which of [0, 1]) {
      let shift = 0;
      let result = 0;
      let byte: number;
      do {
        byte = str.charCodeAt(index++) - 63;
        result |= (byte & 0x1f) << shift;
        shift += 5;
      } while (byte >= 0x20 && index < str.length);
      const delta = result & 1 ? ~(result >> 1) : result >> 1;
      if (which === 0) lat += delta;
      else lng += delta;
    }
    coords.push([lat / factor, lng / factor]);
  }
  return coords;
}

const BED_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M2 4v16"/><path d="M2 8h18a2 2 0 0 1 2 2v10"/><path d="M2 17h20"/><path d="M6 8v9"/></svg>';

export interface MapMarker {
  key: string;
  lat: number;
  lng: number;
  color: string;
  label: string;
  kind: 'activity' | 'hotel';
  popup?: string;
}

export interface MapLine {
  key: string;
  points: LatLng[];
  color: string;
  dashed?: boolean;
}

export function markerHtml(m: MapMarker, focused = false): string {
  const cls = `tp-pin${m.kind === 'hotel' ? ' tp-pin-hotel' : ''}${focused ? ' tp-pin-focus' : ''}`;
  const inner = m.kind === 'hotel' ? BED_SVG : m.label;
  return `<div class="${cls}" style="--c:${m.color}">${inner}</div>`;
}
