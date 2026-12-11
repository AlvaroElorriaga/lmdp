import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

export type Pt = { lat: number; lng: number; color?: string; label?: string };

/** Mapa para poner un pin (y enseñar resultados). */
export function MapPick({ value, onPick, points = [], lines = [], center = { lat: 43.263, lng: -2.935 }, zoom = 12 }: {
  value?: Pt | null; onPick?: (p: Pt) => void; points?: Pt[]; lines?: [Pt, Pt][]; center?: Pt; zoom?: number;
}) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const cb = useRef(onPick);
  cb.current = onPick;

  useEffect(() => {
    if (!el.current || map.current) return;
    const m = L.map(el.current, { zoomControl: false, attributionControl: true, worldCopyJump: true }).setView([center.lat, center.lng], zoom);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(m);
    L.control.zoom({ position: 'bottomright' }).addTo(m);
    m.on('click', (e: L.LeafletMouseEvent) => cb.current?.({ lat: e.latlng.lat, lng: e.latlng.lng }));
    layer.current = L.layerGroup().addTo(m);
    map.current = m;
    return () => { m.remove(); map.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const g = layer.current;
    if (!g) return;
    g.clearLayers();
    for (const [a, b] of lines) L.polyline([[a.lat, a.lng], [b.lat, b.lng]], { color: '#f5c542', weight: 2, dashArray: '5 6' }).addTo(g);
    for (const p of points) {
      const mk = L.circleMarker([p.lat, p.lng], { radius: 8, color: '#0b0d10', weight: 2, fillColor: p.color ?? '#5cc8ff', fillOpacity: 1 }).addTo(g);
      if (p.label) mk.bindTooltip(p.label, { permanent: true, direction: 'top', offset: [0, -8], className: 'maptip' });
    }
    if (value) L.circleMarker([value.lat, value.lng], { radius: 10, color: '#0b0d10', weight: 3, fillColor: '#f5c542', fillOpacity: 1 }).addTo(g);
    if (points.length >= 2) map.current?.fitBounds(L.latLngBounds(points.map((p) => [p.lat, p.lng] as [number, number])).pad(0.3), { maxZoom: 15 });
  }, [value, JSON.stringify(points), JSON.stringify(lines)]);

  return <div ref={el} className="map" />;
}
