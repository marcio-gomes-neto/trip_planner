import { clsx } from 'clsx';
import L from 'leaflet';
import { useEffect, useMemo, useRef } from 'react';
import { type MapLine, type MapMarker, markerHtml, TILE_OPTIONS, TILE_URL } from '../lib/maps';

interface Props {
  markers: MapMarker[];
  lines?: MapLine[];
  center?: { lat: number; lng: number } | null;
  className?: string;
  /** false = mapa estático (usado no PDF) */
  interactive?: boolean;
  focusKey?: string | null;
  onMarkerClick?: (key: string) => void;
  /** Chamado quando os tiles visíveis terminaram de carregar */
  onReady?: () => void;
}

export function LeafletMap({ markers, lines = [], center, className, interactive = true, focusKey, onMarkerClick, onReady }: Props) {
  const elRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tilesRef = useRef<L.TileLayer | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const markerRefs = useRef(new Map<string, { marker: L.Marker; data: MapMarker }>());
  const props = useRef({ markers, lines, center, onMarkerClick, onReady, focusKey });
  props.current = { markers, lines, center, onMarkerClick, onReady, focusKey };

  // Cria o mapa uma única vez
  useEffect(() => {
    const el = elRef.current!;
    const map = L.map(el, {
      zoomControl: interactive,
      dragging: interactive,
      scrollWheelZoom: interactive,
      doubleClickZoom: interactive,
      boxZoom: interactive,
      keyboard: interactive,
      touchZoom: interactive,
      fadeAnimation: interactive,
      zoomAnimation: interactive,
      markerZoomAnimation: interactive,
      // Mapas estáticos (PDF) usam zoom fracionado para enquadrar melhor os marcadores
      zoomSnap: interactive ? 1 : 0.25,
      attributionControl: true,
    });
    map.attributionControl.setPrefix(false);
    tilesRef.current = L.tileLayer(TILE_URL, TILE_OPTIONS).addTo(map);
    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(el);
    return () => {
      ro.disconnect();
      map.remove();
      mapRef.current = null;
    };
  }, [interactive]);

  // Redesenha só quando o conteúdo realmente muda
  const signature = useMemo(() => JSON.stringify({ markers, lines, center }), [markers, lines, center]);

  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    const tiles = tilesRef.current;
    if (!map || !layer || !tiles) return;
    const { markers, lines, center } = props.current;

    layer.clearLayers();
    markerRefs.current.clear();
    const bounds = L.latLngBounds([]);

    for (const line of lines) {
      if (line.points.length < 2) continue;
      L.polyline(line.points, {
        color: line.color,
        weight: 4,
        opacity: 0.8,
        dashArray: line.dashed ? '2 8' : undefined,
        lineCap: 'round',
      }).addTo(layer);
      for (const p of line.points) bounds.extend(p);
    }

    for (const m of markers) {
      const focused = props.current.focusKey === m.key;
      const icon = L.divIcon({ className: 'tp-divicon', html: markerHtml(m, focused), iconSize: [30, 30], iconAnchor: [15, 15], popupAnchor: [0, -14] });
      const marker = L.marker([m.lat, m.lng], { icon, keyboard: false, zIndexOffset: m.kind === 'hotel' ? -100 : 0 }).addTo(layer);
      if (m.popup && interactive) marker.bindPopup(m.popup, { maxWidth: 260 });
      marker.on('click', () => props.current.onMarkerClick?.(m.key));
      markerRefs.current.set(m.key, { marker, data: m });
      bounds.extend([m.lat, m.lng]);
    }

    map.invalidateSize();
    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 16, animate: false });
    } else if (center) {
      map.setView([center.lat, center.lng], 12, { animate: false });
    } else {
      map.setView([20, 0], 2, { animate: false });
    }

    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      props.current.onReady?.();
    };
    const timeout = setTimeout(finish, 12_000);
    const raf = requestAnimationFrame(() => {
      if (!tiles.isLoading()) setTimeout(finish, 150);
      else tiles.once('load', () => setTimeout(finish, 150));
    });
    return () => {
      clearTimeout(timeout);
      cancelAnimationFrame(raf);
    };
  }, [signature, interactive]);

  // Destaque do marcador selecionado
  useEffect(() => {
    const map = mapRef.current;
    for (const [key, { marker, data }] of markerRefs.current) {
      const icon = L.divIcon({ className: 'tp-divicon', html: markerHtml(data, key === focusKey), iconSize: [30, 30], iconAnchor: [15, 15], popupAnchor: [0, -14] });
      marker.setIcon(icon);
      marker.setZIndexOffset(key === focusKey ? 1000 : data.kind === 'hotel' ? -100 : 0);
    }
    if (!map || !focusKey) return;
    const entry = markerRefs.current.get(focusKey);
    if (entry) {
      map.panTo(entry.marker.getLatLng(), { animate: true });
      if (interactive) entry.marker.openPopup();
    }
  }, [focusKey, signature, interactive]);

  return <div ref={elRef} className={clsx('h-full w-full', className)} />;
}
