import { Injectable } from '@nestjs/common';

// CHỦ: TV3 | NGƯỜI DÙNG: TV2 (check-in điểm tái chế)
export interface IGreenPointService {
  award(
    userId: number,
    type: string,
    points: number,
    refType?: string,
    refId?: string,
  ): Promise<void>;
}

export const GREEN_POINT_SERVICE = Symbol('GREEN_POINT_SERVICE');

@Injectable()
export class GreenPointStubService implements IGreenPointService {
  async award(
    _userId: number,
    _type: string,
    _points: number,
    _refType?: string,
    _refId?: string,
  ): Promise<void> {
    // Stub no-op — TV3 thay bằng GreenPointService thật
  }
}

