import { googleDirectionsUrl } from '@shared/google';
import type { Accommodation, Activity } from '@shared/types';
import { CATEGORIES, TRAVEL_MODES } from './categories';
import { esc, shortAddress } from './format';
import { decodePolyline, type LatLng, type MapLine, type MapMarker } from './maps';
import { minToHHMM } from './time';

function popupHtml(opts: { time?: string; title: string; address?: string | null; route?: string | null }): string {
  return `<div class="tp-popup">
    ${opts.time ? `<div class="tp-popup-time">${esc(opts.time)}</div>` : ''}
    <strong>${esc(opts.title)}</strong>
    ${opts.address ? `<div class="tp-popup-addr">${esc(shortAddress(opts.address, 4))}</div>` : ''}
    ${opts.route ? `<a href="${esc(opts.route)}" target="_blank" rel="noopener">Abrir rota no Google Maps ↗</a>` : ''}
  </div>`;
}

export function hotelMarker(hotel: Accommodation): MapMarker | null {
  if (hotel.lat == null || hotel.lng == null) return null;
  return {
    key: `hotel-${hotel.id}`,
    kind: 'hotel',
    lat: hotel.lat,
    lng: hotel.lng,
    color: '#0f172a',
    label: 'H',
    popup: popupHtml({ time: 'Hospedagem', title: hotel.name, address: hotel.address, route: googleDirectionsUrl(hotel) }),
  };
}

/**
 * Monta marcadores numerados e linhas de trajeto de um dia.
 * `dayColor` pinta tudo da mesma cor (usado no mapa geral).
 */
export function buildDayMapData(
  acts: Activity[],
  hotel: Accommodation | null,
  opts: { dayColor?: string; prefix?: string } = {},
): { markers: MapMarker[]; lines: MapLine[] } {
  const prefix = opts.prefix ?? '';
  const markers: MapMarker[] = [];
  const lines: MapLine[] = [];
  let prev: LatLng | null = null;

  const hm = hotel ? hotelMarker(hotel) : null;
  if (hm) {
    markers.push(hm);
    prev = [hm.lat, hm.lng];
  }

  acts.forEach((a, i) => {
    if (a.lat == null || a.lng == null) return;
    const cur: LatLng = [a.lat, a.lng];
    const time = a.start_min != null ? `${minToHHMM(a.start_min)}${a.duration_min ? ` – ${minToHHMM(a.start_min + a.duration_min)}` : ''}` : '';
    markers.push({
      key: `${prefix}a${a.id}`,
      kind: 'activity',
      lat: a.lat,
      lng: a.lng,
      color: opts.dayColor ?? CATEGORIES[a.category].color,
      label: String(i + 1),
      popup: popupHtml({
        time: time || CATEGORIES[a.category].label,
        title: a.title,
        address: a.address,
        route: googleDirectionsUrl(a, a.travel_mode),
      }),
    });
    if (prev) {
      const color = opts.dayColor ?? TRAVEL_MODES[a.travel_mode].color;
      if (a.travel_geometry) {
        lines.push({ key: `${prefix}l${a.id}`, points: decodePolyline(a.travel_geometry), color });
      } else {
        lines.push({ key: `${prefix}l${a.id}`, points: [prev, cur], color, dashed: true });
      }
    }
    prev = cur;
  });

  return { markers, lines };
}
