'use client';

import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { useEffect } from 'react';
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet';

const PIN_ICON = L.divIcon({
  className: '',
  html: `<div style="width:28px;height:28px;border-radius:9999px;background:#2F6B4F;border:3px solid #fff;box-shadow:0 3px 10px rgba(0,0,0,0.28);display:flex;align-items:center;justify-content:center;">
    <div style="width:8px;height:8px;border-radius:9999px;background:#E07A3F;"></div>
  </div>`,
  iconSize: [28, 28],
  iconAnchor: [14, 14],
});

function Recenter({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap();
  useEffect(() => {
    map.setView([lat, lng], map.getZoom(), { animate: true });
  }, [lat, lng, map]);
  return null;
}

function ClickHandler({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      onPick(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
}

interface MapPickerInnerProps {
  lat: number;
  lng: number;
  onPick: (lat: number, lng: number) => void;
  height?: number;
}

export default function MapPickerInner({
  lat,
  lng,
  onPick,
  height = 280,
}: MapPickerInnerProps) {
  return (
    <div
      style={{ height }}
      className="relative z-0 isolate w-full overflow-hidden rounded-xl border border-border"
    >
      <MapContainer
        center={[lat, lng]}
        zoom={14}
        scrollWheelZoom
        style={{ height: '100%', width: '100%' }}
      >
        <TileLayer
          attribution="&copy; OpenStreetMap contributors"
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <Recenter lat={lat} lng={lng} />
        <ClickHandler onPick={onPick} />
        <Marker
          position={[lat, lng]}
          icon={PIN_ICON}
          draggable
          eventHandlers={{
            dragend: (e) => {
              const marker = e.target as L.Marker;
              const pos = marker.getLatLng();
              onPick(pos.lat, pos.lng);
            },
          }}
        />
      </MapContainer>
    </div>
  );
}
