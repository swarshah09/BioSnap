import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

export interface MapPoint {
  lat: number;
  lng: number;
  label: string;
  color: string;
  radius?: number;
}

/** Leaflet + OpenStreetMap tiles. Pins use circle markers (no image assets). Positions are demonstration locations, not live GPS. */
export function MapView({
  points,
  height = 380,
  label,
}: {
  points: MapPoint[];
  height?: number;
  label: string;
}) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  useEffect(() => {
    if (!el.current || map.current) return;
    map.current = L.map(el.current, { scrollWheelZoom: false }).setView([25.6, 74.6], 6);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map.current);
    layer.current = L.layerGroup().addTo(map.current);
    return () => {
      map.current?.remove();
      map.current = null;
    };
  }, []);
  useEffect(() => {
    if (!map.current || !layer.current) return;
    layer.current.clearLayers();
    points.forEach((p) =>
      L.circleMarker([p.lat, p.lng], {
        radius: p.radius ?? 8,
        color: '#fff',
        weight: 2,
        fillColor: p.color,
        fillOpacity: 0.95,
      })
        .bindTooltip(p.label)
        .addTo(layer.current!),
    );
    if (points.length)
      map.current.fitBounds(L.latLngBounds(points.map((p) => [p.lat, p.lng] as [number, number])), {
        padding: [30, 30],
        maxZoom: 9,
      });
  }, [points]);
  return (
    <div
      ref={el}
      style={{ height, borderRadius: 14, border: '1px solid var(--border)', overflow: 'hidden' }}
      role="img"
      aria-label={label}
    />
  );
}
