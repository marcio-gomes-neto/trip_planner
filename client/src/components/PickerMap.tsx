import { clsx } from 'clsx';
import L from 'leaflet';
import { useEffect, useRef } from 'react';
import { TILE_OPTIONS, TILE_URL } from '../lib/maps';

interface Props {
  value: { lat: number; lng: number } | null;
  center?: { lat: number; lng: number } | null;
  onPick: (lat: number, lng: number) => void;
  className?: string;
}

const pinIcon = L.divIcon({
  className: 'tp-divicon',
  html: '<div class="tp-pin" style="--c:#4f46e5">📍</div>',
  iconSize: [30, 30],
  iconAnchor: [15, 15],
});

/** Mapa para escolher um ponto clicando ou arrastando o marcador. */
export function PickerMap({ value, center, onPick, className }: Props) {
  const elRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const pickRef = useRef(onPick);
  pickRef.current = onPick;

  useEffect(() => {
    const start = value ?? center;
    const map = L.map(elRef.current!).setView(start ? [start.lat, start.lng] : [20, 0], value ? 16 : start ? 13 : 2);
    map.attributionControl.setPrefix(false);
    L.tileLayer(TILE_URL, TILE_OPTIONS).addTo(map);
    map.on('click', (e: L.LeafletMouseEvent) => pickRef.current(e.latlng.lat, e.latlng.lng));
    mapRef.current = map;
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(elRef.current!);
    return () => {
      ro.disconnect();
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!value) {
      markerRef.current?.remove();
      markerRef.current = null;
      return;
    }
    if (!markerRef.current) {
      const m = L.marker([value.lat, value.lng], { draggable: true, icon: pinIcon }).addTo(map);
      m.on('dragend', () => {
        const ll = m.getLatLng();
        pickRef.current(ll.lat, ll.lng);
      });
      markerRef.current = m;
    } else {
      markerRef.current.setLatLng([value.lat, value.lng]);
    }
  }, [value?.lat, value?.lng]);

  return <div ref={elRef} className={clsx('w-full overflow-hidden rounded-lg border border-slate-200', className)} />;
}
