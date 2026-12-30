import { Injectable } from '@nestjs/common';
import { BR } from '@reloop/shared';
import {
  GeoCoord,
  IShippingService,
  ShippingQuoteResult,
} from '../../contracts/shipping.contract';

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineKm(from: GeoCoord, to: GeoCoord): number {
  const R = 6371;
  const dLat = toRad(to.lat - from.lat);
  const dLng = toRad(to.lng - from.lng);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(from.lat)) *
      Math.cos(toRad(to.lat)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

@Injectable()
export class ShippingService implements IShippingService {
  quote(from: GeoCoord, to: GeoCoord, weightG: number): ShippingQuoteResult {
    const distanceKm = haversineKm(from, to);
    const weightKg = Math.max(0.1, (weightG || 300) / 1000);
    const extraSteps = Math.ceil(Math.max(0, weightKg - 0.5) / 0.5);

    let zone: 'LOCAL' | 'REGION' | 'FAR' = 'FAR';
    if (distanceKm <= BR.SHIPPING.LOCAL_KM) {
      zone = 'LOCAL';
    } else if (distanceKm <= BR.SHIPPING.REGION_KM) {
      zone = 'REGION';
    }

    const base = BR.SHIPPING.BASE[zone];
    const step = BR.SHIPPING.STEP_PER_500G[zone];
    const fee = base + extraSteps * step;

    return { fee, distanceKm, zone };
  }
}

