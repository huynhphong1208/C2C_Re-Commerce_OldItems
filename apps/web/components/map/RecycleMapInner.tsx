'use client';

import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { useEffect } from 'react';
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';

const RECYCLE_ICON = L.divIcon({
  className: '',
  html: `<div style="width:26px;height:26px;border-radius:9999px;background:#2F6B4F;border:2.5px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.28);display:flex;align-items:center;justify-content:center;color:#fff;font-size:12px;font-weight:700;">♻</div>`,
  iconSize: [26, 26],
  iconAnchor: [13, 13],
});

export interface RecyclePointItem {
  id: number;
  name: string;
  address: string;
  province: string;
  lat: number;
  lng: number;
  openHours: string | null;
  acceptedItems: string | null;
  distanceKm: number | null;
}

function Recenter({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap();
  useEffect(() => {
    map.setView([lat, lng], 12, { animate: true });
  }, [lat, lng, map]);
  return null;
}

interface RecycleMapInnerProps {
  centerLat: number;
  centerLng: number;
  points: RecyclePointItem[];
  onSelectPoint: (p: RecyclePointItem) => void;
}

export default function RecycleMapInner({
  centerLat,
  centerLng,
  points,
  onSelectPoint,
}: RecycleMapInnerProps) {
  return (
    <div className="relative z-0 isolate h-[460px] w-full overflow-hidden rounded-2xl border border-border md:h-[580px]">
      <MapContainer
        center={[centerLat, centerLng]}
        zoom={12}
        scrollWheelZoom
        style={{ height: '100%', width: '100%' }}
      >
        <TileLayer
          attribution="&copy; OpenStreetMap contributors"
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <Recenter lat={centerLat} lng={centerLng} />
        {points.map((p) => (
          <Marker
            key={p.id}
            position={[p.lat, p.lng]}
            icon={RECYCLE_ICON}
            eventHandlers={{ click: () => onSelectPoint(p) }}
          >
            <Popup>
              <div className="w-48 space-y-1">
                <p className="text-xs font-semibold text-foreground">{p.name}</p>
                <p className="text-[11px] text-muted-foreground">{p.address}</p>
                {p.openHours && (
                  <p className="text-[11px] text-primary">{p.openHours}</p>
                )}
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}
