'use client';

import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import Link from 'next/link';
import { useEffect } from 'react';
import { Circle, MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import { formatVnd } from '@/lib/format';
import type { ListingDetail } from '@/lib/catalog-api';

const USER_ICON = L.divIcon({
  className: '',
  html: `<div style="width:18px;height:18px;border-radius:9999px;background:#2B6CB0;border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.3);"></div>`,
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

const ITEM_ICON = L.divIcon({
  className: '',
  html: `<div style="width:22px;height:22px;border-radius:9999px;background:#2F6B4F;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.25);"></div>`,
  iconSize: [22, 22],
  iconAnchor: [11, 11],
});

function Recenter({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap();
  useEffect(() => {
    map.setView([lat, lng], map.getZoom(), { animate: true });
  }, [lat, lng, map]);
  return null;
}

interface NearbyListing extends ListingDetail {
  distanceKm?: number | null;
}

interface ListingsMapInnerProps {
  centerLat: number;
  centerLng: number;
  radiusKm: number;
  listings: NearbyListing[];
}

export default function ListingsMapInner({
  centerLat,
  centerLng,
  radiusKm,
  listings,
}: ListingsMapInnerProps) {
  return (
    <div className="relative z-0 isolate h-[460px] w-full overflow-hidden rounded-2xl border border-border md:h-[600px]">
      <MapContainer
        center={[centerLat, centerLng]}
        zoom={13}
        scrollWheelZoom
        style={{ height: '100%', width: '100%' }}
      >
        <TileLayer
          attribution="&copy; OpenStreetMap contributors"
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <Recenter lat={centerLat} lng={centerLng} />
        <Circle
          center={[centerLat, centerLng]}
          radius={radiusKm * 1000}
          pathOptions={{ color: '#2F6B4F', fillColor: '#2F6B4F', fillOpacity: 0.08, weight: 1.5 }}
        />
        <Marker position={[centerLat, centerLng]} icon={USER_ICON}>
          <Popup>Vị trí của bạn</Popup>
        </Marker>
        {listings.map((item) => (
          <Marker key={item.id} position={[item.lat, item.lng]} icon={ITEM_ICON}>
            <Popup>
              <Link href={`/san-pham/${item.slug}`} className="block w-44 space-y-1.5">
                {item.images?.[0]?.url && (
                  <img
                    src={item.images[0].url}
                    alt={item.title}
                    className="h-28 w-full rounded object-cover"
                  />
                )}
                <p className="line-clamp-1 text-xs font-semibold text-foreground">
                  {item.title}
                </p>
                <p className="text-xs font-bold text-primary">
                  {formatVnd(item.price)}
                  {item.distanceKm != null ? ` · ~${item.distanceKm} km` : ''}
                </p>
              </Link>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}
