export type VietnamRegion = 'Bắc' | 'Trung' | 'Nam';

export interface ProvinceInfo {
  code: string;
  name: string;
  region: VietnamRegion;
  lat: number;
  lng: number;
  weight: number;
}

/**
 * 34 tỉnh/thành phố Việt Nam sau sắp xếp đơn vị hành chính 07/2025 (Nghị quyết 202/2025/QH15).
 * Tên 'TP. Hồ Chí Minh', 'Hà Nội', 'Đà Nẵng', 'Hải Phòng', 'Cần Thơ' giữ khớp 100% với fixtures của TV1 & TV2.
 * Các tên tỉnh cũ (63 tỉnh) vẫn được tự động gom về tỉnh/thành mới qua normalizeProvinceName().
 */
export const PROVINCES: readonly ProvinceInfo[] = [
  // Miền Bắc (15 tỉnh/thành)
  { code: '01', name: 'Hà Nội', region: 'Bắc', lat: 21.0285, lng: 105.8542, weight: 0.22 },
  { code: '31', name: 'Hải Phòng', region: 'Bắc', lat: 20.8449, lng: 106.6881, weight: 0.044 }, // Hải Phòng + Hải Dương
  { code: '22', name: 'Quảng Ninh', region: 'Bắc', lat: 21.0064, lng: 107.2925, weight: 0.016 },
  { code: '27', name: 'Bắc Ninh', region: 'Bắc', lat: 21.1861, lng: 106.0763, weight: 0.025 }, // Bắc Ninh + Bắc Giang
  { code: '33', name: 'Hưng Yên', region: 'Bắc', lat: 20.6464, lng: 106.0511, weight: 0.019 }, // Hưng Yên + Thái Bình
  { code: '37', name: 'Ninh Bình', region: 'Bắc', lat: 20.2506, lng: 105.9745, weight: 0.02 }, // Ninh Bình + Hà Nam + Nam Định
  { code: '25', name: 'Phú Thọ', region: 'Bắc', lat: 21.3227, lng: 105.2528, weight: 0.022 }, // Phú Thọ + Vĩnh Phúc + Hòa Bình
  { code: '19', name: 'Thái Nguyên', region: 'Bắc', lat: 21.5672, lng: 105.8252, weight: 0.014 }, // Thái Nguyên + Bắc Kạn
  { code: '08', name: 'Tuyên Quang', region: 'Bắc', lat: 21.8236, lng: 105.2142, weight: 0.007 }, // Tuyên Quang + Hà Giang
  { code: '10', name: 'Lào Cai', region: 'Bắc', lat: 22.4809, lng: 103.9755, weight: 0.009 }, // Lào Cai + Yên Bái
  { code: '20', name: 'Lạng Sơn', region: 'Bắc', lat: 21.8537, lng: 106.7615, weight: 0.004 },
  { code: '04', name: 'Cao Bằng', region: 'Bắc', lat: 22.6657, lng: 106.2579, weight: 0.002 },
  { code: '14', name: 'Sơn La', region: 'Bắc', lat: 21.3256, lng: 103.9188, weight: 0.005 },
  { code: '11', name: 'Điện Biên', region: 'Bắc', lat: 21.386, lng: 103.023, weight: 0.003 },
  { code: '12', name: 'Lai Châu', region: 'Bắc', lat: 22.3864, lng: 103.4703, weight: 0.002 },

  // Miền Trung & Tây Nguyên (11 tỉnh/thành)
  { code: '38', name: 'Thanh Hóa', region: 'Trung', lat: 19.8067, lng: 105.7852, weight: 0.018 },
  { code: '40', name: 'Nghệ An', region: 'Trung', lat: 18.6796, lng: 105.6813, weight: 0.018 },
  { code: '42', name: 'Hà Tĩnh', region: 'Trung', lat: 18.3559, lng: 105.8877, weight: 0.007 },
  { code: '44', name: 'Quảng Trị', region: 'Trung', lat: 16.7404, lng: 107.1855, weight: 0.009 }, // Quảng Trị + Quảng Bình
  { code: '46', name: 'Huế', region: 'Trung', lat: 16.4637, lng: 107.5909, weight: 0.016 }, // TP. Huế
  { code: '48', name: 'Đà Nẵng', region: 'Trung', lat: 16.0544, lng: 108.2022, weight: 0.07 }, // Đà Nẵng + Quảng Nam
  { code: '51', name: 'Quảng Ngãi', region: 'Trung', lat: 15.1214, lng: 108.8044, weight: 0.01 }, // Quảng Ngãi + Kon Tum
  { code: '52', name: 'Gia Lai', region: 'Trung', lat: 13.782, lng: 109.2197, weight: 0.018 }, // Gia Lai + Bình Định
  { code: '56', name: 'Khánh Hòa', region: 'Trung', lat: 12.2388, lng: 109.1967, weight: 0.02 }, // Khánh Hòa + Ninh Thuận
  { code: '66', name: 'Đắk Lắk', region: 'Trung', lat: 12.6667, lng: 108.05, weight: 0.016 }, // Đắk Lắk + Phú Yên
  { code: '68', name: 'Lâm Đồng', region: 'Trung', lat: 11.9404, lng: 108.4583, weight: 0.026 }, // Lâm Đồng + Bình Thuận + Đắk Nông

  // Miền Nam (8 tỉnh/thành)
  { code: '79', name: 'TP. Hồ Chí Minh', region: 'Nam', lat: 10.7769, lng: 106.7009, weight: 0.346 }, // HCM + Bình Dương + BR-VT
  { code: '75', name: 'Đồng Nai', region: 'Nam', lat: 10.9574, lng: 106.8427, weight: 0.03 }, // Đồng Nai + Bình Phước
  { code: '80', name: 'Tây Ninh', region: 'Nam', lat: 11.3352, lng: 106.1099, weight: 0.017 }, // Tây Ninh + Long An
  { code: '82', name: 'Đồng Tháp', region: 'Nam', lat: 10.4493, lng: 106.3421, weight: 0.016 }, // Đồng Tháp + Tiền Giang
  { code: '86', name: 'Vĩnh Long', region: 'Nam', lat: 10.2537, lng: 105.9722, weight: 0.018 }, // Vĩnh Long + Bến Tre + Trà Vinh
  { code: '92', name: 'Cần Thơ', region: 'Nam', lat: 10.0452, lng: 105.7469, weight: 0.037 }, // Cần Thơ + Sóc Trăng + Hậu Giang
  { code: '91', name: 'An Giang', region: 'Nam', lat: 10.5216, lng: 105.1259, weight: 0.018 }, // An Giang + Kiên Giang
  { code: '96', name: 'Cà Mau', region: 'Nam', lat: 9.1768, lng: 105.1524, weight: 0.009 }, // Cà Mau + Bạc Liêu
] as const;

export const PROVINCE_MAP: ReadonlyMap<string, ProvinceInfo> = new Map(
  PROVINCES.map((p) => [p.name, p]),
);

function stripVietnamese(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Ánh xạ cả tên tỉnh mới (34), tên tỉnh cũ (63) trước 07/2025,
 * lẫn các thành phố phổ biến về đúng 34 đơn vị hành chính chuẩn.
 */
const ALIAS_KEYS: Record<string, string> = {
  // TP. Hồ Chí Minh (gồm Bình Dương, Bà Rịa - Vũng Tàu cũ)
  'ho chi minh': 'TP. Hồ Chí Minh',
  'ho chi minh city': 'TP. Hồ Chí Minh',
  'tp ho chi minh': 'TP. Hồ Chí Minh',
  'thanh pho ho chi minh': 'TP. Hồ Chí Minh',
  tphcm: 'TP. Hồ Chí Minh',
  'tp hcm': 'TP. Hồ Chí Minh',
  hcm: 'TP. Hồ Chí Minh',
  'sai gon': 'TP. Hồ Chí Minh',
  saigon: 'TP. Hồ Chí Minh',
  'binh duong': 'TP. Hồ Chí Minh',
  'ba ria vung tau': 'TP. Hồ Chí Minh',
  'vung tau': 'TP. Hồ Chí Minh',
  'thu dau mot': 'TP. Hồ Chí Minh',
  'thu duc': 'TP. Hồ Chí Minh',

  // Hà Nội
  hanoi: 'Hà Nội',
  'ha noi': 'Hà Nội',
  'ha noi city': 'Hà Nội',

  // Hải Phòng (gồm Hải Dương cũ)
  haiphong: 'Hải Phòng',
  'hai phong': 'Hải Phòng',
  'hai phong city': 'Hải Phòng',
  'hai duong': 'Hải Phòng',

  // Huế (Thừa Thiên Huế cũ)
  hue: 'Huế',
  'tp hue': 'Huế',
  'thua thien hue': 'Huế',

  // Đà Nẵng (gồm Quảng Nam cũ)
  danang: 'Đà Nẵng',
  'da nang': 'Đà Nẵng',
  'da nang city': 'Đà Nẵng',
  'quang nam': 'Đà Nẵng',
  'hoi an': 'Đà Nẵng',
  'tam ky': 'Đà Nẵng',

  // Cần Thơ (gồm Sóc Trăng, Hậu Giang cũ)
  cantho: 'Cần Thơ',
  'can tho': 'Cần Thơ',
  'can tho city': 'Cần Thơ',
  'soc trang': 'Cần Thơ',
  'hau giang': 'Cần Thơ',

  // Bắc Ninh (gồm Bắc Giang cũ)
  'bac ninh': 'Bắc Ninh',
  'bac giang': 'Bắc Ninh',

  // Hưng Yên (gồm Thái Bình cũ)
  'hung yen': 'Hưng Yên',
  'thai binh': 'Hưng Yên',

  // Ninh Bình (gồm Hà Nam, Nam Định cũ)
  'ninh binh': 'Ninh Bình',
  'ha nam': 'Ninh Bình',
  'nam dinh': 'Ninh Bình',

  // Phú Thọ (gồm Vĩnh Phúc, Hòa Bình cũ)
  'phu tho': 'Phú Thọ',
  'vinh phuc': 'Phú Thọ',
  'hoa binh': 'Phú Thọ',
  'viet tri': 'Phú Thọ',

  // Thái Nguyên (gồm Bắc Kạn cũ)
  'thai nguyen': 'Thái Nguyên',
  'bac kan': 'Thái Nguyên',
  'bac can': 'Thái Nguyên',

  // Tuyên Quang (gồm Hà Giang cũ)
  'tuyen quang': 'Tuyên Quang',
  'ha giang': 'Tuyên Quang',

  // Lào Cai (gồm Yên Bái cũ)
  'lao cai': 'Lào Cai',
  'yen bai': 'Lào Cai',

  // Các tỉnh miền Bắc giữ nguyên
  'quang ninh': 'Quảng Ninh',
  'ha long': 'Quảng Ninh',
  'lang son': 'Lạng Sơn',
  'cao bang': 'Cao Bằng',
  'son la': 'Sơn La',
  'dien bien': 'Điện Biên',
  'lai chau': 'Lai Châu',

  // Bắc Trung Bộ giữ nguyên + Quảng Trị mới
  'thanh hoa': 'Thanh Hóa',
  'nghe an': 'Nghệ An',
  vinh: 'Nghệ An',
  'ha tinh': 'Hà Tĩnh',
  'quang tri': 'Quảng Trị',
  'quang binh': 'Quảng Trị',
  'dong hoi': 'Quảng Trị',

  // Quảng Ngãi (gồm Kon Tum cũ)
  'quang ngai': 'Quảng Ngãi',
  'kon tum': 'Quảng Ngãi',

  // Gia Lai (gồm Bình Định cũ)
  'gia lai': 'Gia Lai',
  'binh dinh': 'Gia Lai',
  'quy nhon': 'Gia Lai',
  pleiku: 'Gia Lai',

  // Khánh Hòa (gồm Ninh Thuận cũ)
  'khanh hoa': 'Khánh Hòa',
  'nha trang': 'Khánh Hòa',
  'ninh thuan': 'Khánh Hòa',
  'phan rang': 'Khánh Hòa',

  // Đắk Lắk (gồm Phú Yên cũ)
  'dak lak': 'Đắk Lắk',
  'dac lak': 'Đắk Lắk',
  'dac lac': 'Đắk Lắk',
  'buon ma thuot': 'Đắk Lắk',
  'phu yen': 'Đắk Lắk',
  'tuy hoa': 'Đắk Lắk',

  // Lâm Đồng (gồm Bình Thuận, Đắk Nông cũ)
  'lam dong': 'Lâm Đồng',
  'da lat': 'Lâm Đồng',
  dalat: 'Lâm Đồng',
  'bao loc': 'Lâm Đồng',
  'binh thuan': 'Lâm Đồng',
  'phan thiet': 'Lâm Đồng',
  'dak nong': 'Lâm Đồng',
  'dac nong': 'Lâm Đồng',

  // Đồng Nai (gồm Bình Phước cũ)
  'dong nai': 'Đồng Nai',
  'bien hoa': 'Đồng Nai',
  'binh phuoc': 'Đồng Nai',
  'dong xoai': 'Đồng Nai',

  // Tây Ninh (gồm Long An cũ)
  'tay ninh': 'Tây Ninh',
  'long an': 'Tây Ninh',
  'tan an': 'Tây Ninh',

  // Đồng Tháp (gồm Tiền Giang cũ)
  'dong thap': 'Đồng Tháp',
  'tien giang': 'Đồng Tháp',
  'my tho': 'Đồng Tháp',
  'cao lanh': 'Đồng Tháp',

  // Vĩnh Long (gồm Bến Tre, Trà Vinh cũ)
  'vinh long': 'Vĩnh Long',
  'ben tre': 'Vĩnh Long',
  'tra vinh': 'Vĩnh Long',

  // An Giang (gồm Kiên Giang cũ)
  'an giang': 'An Giang',
  'kien giang': 'An Giang',
  'long xuyen': 'An Giang',
  'rach gia': 'An Giang',
  'phu quoc': 'An Giang',

  // Cà Mau (gồm Bạc Liêu cũ)
  'ca mau': 'Cà Mau',
  'bac lieu': 'Cà Mau',
};

const STRIPPED_PROVINCE_MAP = new Map<string, string>(
  PROVINCES.map((p) => [stripVietnamese(p.name), p.name]),
);

export function normalizeProvinceName(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (PROVINCE_MAP.has(trimmed)) return trimmed;

  const cleaned = stripVietnamese(trimmed)
    .replace(/^(thanh pho|tinh|tp)\s+/, '')
    .replace(/\s+(city|province)$/, '')
    .trim();

  if (ALIAS_KEYS[cleaned]) return ALIAS_KEYS[cleaned];
  if (STRIPPED_PROVINCE_MAP.has(cleaned)) return STRIPPED_PROVINCE_MAP.get(cleaned)!;

  for (const [alias, canonical] of Object.entries(ALIAS_KEYS)) {
    if (cleaned.includes(alias)) return canonical;
  }

  return null;
}

export function getProvinceByName(name?: string | null): ProvinceInfo | undefined {
  const normalized = normalizeProvinceName(name);
  return normalized ? PROVINCE_MAP.get(normalized) : undefined;
}
