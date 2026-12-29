import { Injectable } from '@nestjs/common';

export interface GeoCoord {
  lat: number;
  lng: number;
}

export interface ShippingQuoteResult {
  fee: number;
  distanceKm: number;
  zone: 'LOCAL' | 'REGION' | 'FAR';
}

// CHỦ: TV1 | NGƯỜI DÙNG: TV2 (ước tính phí ship ở PDP)
export interface IShippingService {
  quote(from: GeoCoord, to: GeoCoord, weightG: number): ShippingQuoteResult;
}

export const SHIPPING_SERVICE = Symbol('SHIPPING_SERVICE');

@Injectable()
export class ShippingStubService implements IShippingService {
  quote(_from: GeoCoord, _to: GeoCoord, _weightG: number): ShippingQuoteResult {
    return { fee: 15000, distanceKm: 5, zone: 'LOCAL' };
  }
}

