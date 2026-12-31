import { ConditionGrade, ListingStatus, PrismaClient } from '@prisma/client';
import { normalizeProvinceName } from '@reloop/shared';
import * as fs from 'fs';
import * as path from 'path';
import {
  ALL_CATEGORIES,
  BRANDS,
  CHILD_CATEGORIES,
  PARENT_CATEGORIES,
  SAMPLE_LISTINGS,
} from '../fixtures/catalog';
import {
  SEED_COUNTS,
  SEED_RANGE,
  SeedRng,
  insertInChunks,
  pickProvince,
  randomDateBetween,
  roundToThousand,
  slugify,
  stripVietnamese,
} from './config';
import { SeededUser } from './users';

export interface SeededListing {
  id: number;
  sellerId: number;
  title: string;
  price: number;
  weightG: number;
  lat: number;
  lng: number;
  province: string;
  categoryId: number;
  co2SavedKg: number;
  conditionGrade: ConditionGrade;
  createdAt: Date;
  isSample: boolean;
}

const CONDITION_MULT: Record<ConditionGrade, number> = {
  NEW_TAG: 1.0,
  LIKE_NEW: 0.85,
  GOOD: 0.68,
  FAIR: 0.48,
  UPCYCLED: 0.92,
};

const PRICE_RANGE_BY_PARENT: Record<string, [number, number]> = {
  ao: [90000, 380000],
  quan: [140000, 520000],
  'vay-dam': [160000, 620000],
  'ao-khoac': [220000, 880000],
  giay: [280000, 1450000],
  'tui-xach': [150000, 950000],
  'phu-kien': [60000, 320000],
  'do-upcycle': [180000, 680000],
};

const SIZES = ['XS', 'S', 'M', 'L', 'XL', 'Free'] as const;
const COLORS = ['Đen', 'Trắng', 'Kem', 'Be', 'Xanh denim', 'Xanh rêu', 'Nâu đất', 'Xám', 'Hồng pastel'] as const;
const MATERIALS = ['Cotton', 'Denim', 'Linen', 'Len', 'Kaki', 'Da PU', 'Tweed', 'Vải bố'] as const;
const ADJECTIVES = [
  'vintage',
  'form rộng',
  'tối giản',
  'cổ điển',
  'thanh lịch',
  'basic',
  'oversized',
  'retro 90s',
  'dễ phối đồ',
  'mặc đi học',
  'công sở',
] as const;

export async function seedBigListings(
  prisma: PrismaClient,
  rng: SeedRng,
  sellers: SeededUser[],
) {
  // 1. Categories (cha trước, con sau)
  const parentCatMap = new Map<string, number>();
  for (const cat of PARENT_CATEGORIES) {
    const created = await prisma.category.create({
      data: {
        name: cat.name,
        slug: cat.slug,
        icon: cat.icon,
        co2PerItemKg: cat.co2PerItemKg,
        waterPerItemL: cat.waterPerItemL,
      },
    });
    parentCatMap.set(cat.slug, created.id);
  }

  const catMap = new Map<string, { id: number; name: string; parentSlug: string | null; co2: number }>();
  for (const p of PARENT_CATEGORIES) {
    catMap.set(p.slug, { id: parentCatMap.get(p.slug)!, name: p.name, parentSlug: null, co2: p.co2PerItemKg });
  }
  for (const cat of CHILD_CATEGORIES) {
    const created = await prisma.category.create({
      data: {
        name: cat.name,
        slug: cat.slug,
        parentId: cat.parentSlug ? parentCatMap.get(cat.parentSlug) ?? null : null,
        icon: cat.icon,
        co2PerItemKg: cat.co2PerItemKg,
        waterPerItemL: cat.waterPerItemL,
      },
    });
    catMap.set(cat.slug, { id: created.id, name: cat.name, parentSlug: cat.parentSlug, co2: cat.co2PerItemKg });
  }

  // 2. Brands
  await prisma.brand.createMany({
    data: BRANDS.map((b) => ({ name: b.name, slug: b.slug })),
  });
  const brands = await prisma.brand.findMany({ orderBy: { id: 'asc' } });
  const brandBySlug = new Map(brands.map((b) => [b.slug, b]));

  // 3. Load Cloudinary image-pool.json
  const poolPath = path.resolve(__dirname, '../fixtures/image-pool.json');
  const imagePool: Record<string, string[]> = fs.existsSync(poolPath)
    ? JSON.parse(fs.readFileSync(poolPath, 'utf8'))
    : {};
  const fallbackPool = Object.values(imagePool).flat();

  const pickImages = (catSlug: string, count: number): string[] => {
    const pool = imagePool[catSlug]?.length ? imagePool[catSlug] : fallbackPool;
    if (pool.length === 0) return [];
    const shuffled = rng.shuffle(pool);
    return shuffled.slice(0, Math.min(count, shuffled.length));
  };

  // 4. Insert 20 SAMPLE_LISTINGS giữ nguyên slug của TV2 (ACTIVE để storefront luôn có đủ ảnh chuẩn)
  const seller1 = sellers.find((s) => s.username === 'seller1') ?? sellers[0];
  const seller2 = sellers.find((s) => s.username === 'seller2') ?? sellers[1] ?? sellers[0];

  const allListingsToInsert: Array<{
    data: any;
    images: Array<{ url: string; position: number; isDefect: boolean }>;
    isSample: boolean;
  }> = [];

  SAMPLE_LISTINGS.forEach((sl, idx) => {
    const cat = catMap.get(sl.categorySlug) ?? catMap.get(CHILD_CATEGORIES[0].slug)!;
    const brand = sl.brandSlug ? brandBySlug.get(sl.brandSlug) : null;
    const seller = idx % 2 === 0 ? seller1 : seller2;
    const province = normalizeProvinceName(sl.province) ?? 'TP. Hồ Chí Minh';
    const createdAt = randomDateBetween(
      rng,
      new Date('2026-10-01T00:00:00+07:00'),
      new Date('2026-12-25T23:59:59+07:00'),
    );
    const searchText = stripVietnamese(
      `${sl.title} ${brand?.name ?? ''} ${cat.name} ${sl.color ?? ''} ${sl.material ?? ''}`,
    );

    allListingsToInsert.push({
      isSample: true,
      images: sl.images,
      data: {
        sellerId: seller.id,
        slug: sl.slug,
        title: sl.title,
        description: sl.description,
        searchText,
        categoryId: cat.id,
        brandId: brand?.id ?? null,
        size: sl.size,
        color: sl.color,
        material: sl.material,
        measurements: sl.measurements ?? undefined,
        conditionGrade: sl.conditionGrade as ConditionGrade,
        defectNote: sl.defectNote,
        price: sl.price,
        originalPrice: sl.originalPrice,
        quantity: 1,
        weightG: sl.weightG,
        lat: sl.lat,
        lng: sl.lng,
        province,
        district: sl.district,
        status: ListingStatus.ACTIVE,
        viewCount: rng.int(45, 320),
        co2SavedKg: cat.co2,
        approvedAt: createdAt,
        createdAt,
      },
    });
  });

  // 5. Sinh thêm listing: ~980 cho đơn hàng (sẽ gán SOLD/RESERVED/ACTIVE bởi orders.ts) + ~310 ACTIVE + ~50 trạng thái khác
  const totalGenerated =
    SEED_COUNTS.TARGET_ORDERS +
    (SEED_COUNTS.ACTIVE_LISTINGS - SAMPLE_LISTINGS.length) +
    SEED_COUNTS.OTHER_LISTINGS;

  const conditionGrades: ConditionGrade[] = [
    ConditionGrade.NEW_TAG,
    ConditionGrade.LIKE_NEW,
    ConditionGrade.GOOD,
    ConditionGrade.FAIR,
    ConditionGrade.UPCYCLED,
  ];

  for (let i = 0; i < totalGenerated; i++) {
    const catFix = rng.pick(CHILD_CATEGORIES);
    const cat = catMap.get(catFix.slug)!;
    const brand = rng.bool(0.75) ? rng.pick(brands) : null;
    const seller = rng.pick(sellers);
    const provInfo = rng.bool(0.85)
      ? { province: seller.province, lat: seller.lat, lng: seller.lng }
      : (() => {
          const p = pickProvince(rng);
          return { province: p.name, lat: p.lat, lng: p.lng };
        })();
    const isUpcycle = catFix.parentSlug === 'do-upcycle';
    const conditionGrade = isUpcycle
      ? ConditionGrade.UPCYCLED
      : rng.pickWeighted(conditionGrades, (g) =>
          g === 'LIKE_NEW' ? 0.34 : g === 'GOOD' ? 0.36 : g === 'NEW_TAG' ? 0.14 : g === 'FAIR' ? 0.11 : 0.05,
        );
    const color = rng.pick(COLORS);
    const size = rng.pick(SIZES);
    const material = rng.pick(MATERIALS);
    const adj = rng.pick(ADJECTIVES);
    const title = `${catFix.name} ${brand ? brand.name + ' ' : ''}${adj} màu ${color.toLowerCase()} size ${size}`.slice(0, 120);

    const [minP, maxP] = PRICE_RANGE_BY_PARENT[catFix.parentSlug || 'ao'] || [100000, 400000];
    const baseNew = rng.int(minP, maxP);
    const originalPrice = roundToThousand(baseNew * rng.float(1.4, 2.2));
    const price = roundToThousand(
      Math.min(originalPrice, Math.max(45000, baseNew * CONDITION_MULT[conditionGrade] * rng.float(0.85, 1.18))),
    );
    const createdAt = randomDateBetween(
      rng,
      new Date(SEED_RANGE.START.getTime() - 10 * 24 * 60 * 60 * 1000),
      new Date(SEED_RANGE.END.getTime() - 2 * 24 * 60 * 60 * 1000),
    );
    const imgs = pickImages(catFix.slug, rng.int(3, 4)).map((url, pos) => ({
      url,
      position: pos,
      isDefect: conditionGrade === ConditionGrade.FAIR && pos === 2,
    }));

    const slug = `${slugify(title)}-${1000 + i}`;
    const searchText = stripVietnamese(`${title} ${brand?.name ?? ''} ${catFix.name} ${color} ${material}`);

    let status: ListingStatus = ListingStatus.ACTIVE;
    let rejectReason: string | null = null;
    if (i < SEED_COUNTS.OTHER_LISTINGS) {
      const r = i % 4;
      status =
        r === 0
          ? ListingStatus.PENDING_REVIEW
          : r === 1
            ? ListingStatus.DRAFT
            : r === 2
              ? ListingStatus.REJECTED
              : ListingStatus.HIDDEN;
      if (status === ListingStatus.REJECTED) {
        rejectReason = rng.pick([
          'Thiếu ảnh cận tem mác/chất liệu',
          'Ảnh mờ, chưa đủ 3 góc chụp',
          'Mô tả chưa rõ lỗi sản phẩm (FAIR)',
        ]);
      }
    }

    allListingsToInsert.push({
      isSample: false,
      images: imgs,
      data: {
        sellerId: seller.id,
        slug,
        title,
        description: `${title}. Chất liệu ${material}, form chuẩn dễ phối. Tình trạng thực tế đúng chuẩn ReLoop, kiểm hàng 72 giờ an tâm qua Escrow.`,
        searchText,
        categoryId: cat.id,
        brandId: brand?.id ?? null,
        size,
        color,
        material,
        measurements: { dai: rng.int(55, 105), ngang: rng.int(42, 62) },
        conditionGrade,
        defectNote:
          conditionGrade === ConditionGrade.FAIR
            ? 'Sờn nhẹ ở mép tay áo/gấu, đã chụp cận ảnh lỗi.'
            : null,
        price,
        originalPrice,
        quantity: 1,
        weightG: rng.int(220, 1200),
        lat: Number((provInfo.lat + rng.float(-0.04, 0.04)).toFixed(4)),
        lng: Number((provInfo.lng + rng.float(-0.04, 0.04)).toFixed(4)),
        province: provInfo.province,
        status,
        rejectReason,
        viewCount: rng.int(12, 450),
        co2SavedKg: cat.co2,
        approvedAt: status === ListingStatus.ACTIVE ? createdAt : null,
        createdAt,
      },
    });
  }

  await insertInChunks(
    allListingsToInsert.map((item) => item.data),
    SEED_COUNTS.BATCH_SIZE,
    (chunk) => prisma.listing.createMany({ data: chunk }),
  );

  const dbListings = await prisma.listing.findMany({
    orderBy: { id: 'asc' },
    select: {
      id: true,
      slug: true,
      sellerId: true,
      title: true,
      price: true,
      weightG: true,
      lat: true,
      lng: true,
      province: true,
      categoryId: true,
      co2SavedKg: true,
      conditionGrade: true,
      status: true,
      createdAt: true,
    },
  });

  const slugToId = new Map(dbListings.map((l) => [l.slug, l.id]));
  const imageRows: Array<{ listingId: number; url: string; position: number; isDefect: boolean }> = [];
  for (const item of allListingsToInsert) {
    const listingId = slugToId.get(item.data.slug);
    if (!listingId) continue;
    for (const img of item.images) {
      imageRows.push({
        listingId,
        url: img.url,
        position: img.position,
        isDefect: img.isDefect,
      });
    }
  }
  await insertInChunks(imageRows, SEED_COUNTS.BATCH_SIZE, (chunk) =>
    prisma.listingImage.createMany({ data: chunk }),
  );

  // 6. Recycle Points (28 điểm thu gom tái chế tại các thành phố lớn)
  const recycleDefs = [
    { name: 'ReLoop Hub Quận 1', address: '12 Nguyễn Huệ, P. Bến Nghé', province: 'TP. Hồ Chí Minh', lat: 10.7745, lng: 106.7034 },
    { name: 'Điểm Xanh Bitexco', address: '2 Hải Triều, Quận 1', province: 'TP. Hồ Chí Minh', lat: 10.7717, lng: 106.7044 },
    { name: 'Trạm Tái Chế Bình Thạnh', address: '150 Xô Viết Nghệ Tĩnh', province: 'TP. Hồ Chí Minh', lat: 10.7995, lng: 106.7102 },
    { name: 'Điểm Thu Gom Gò Vấp', address: '192 Phan Văn Trị', province: 'TP. Hồ Chí Minh', lat: 10.8276, lng: 106.6884 },
    { name: 'Trạm Đồ Cũ Thủ Đức', address: '216 Võ Văn Ngân', province: 'TP. Hồ Chí Minh', lat: 10.8505, lng: 106.7621 },
    { name: 'Điểm Xanh Phú Mỹ Hưng', address: '101 Tôn Dật Tiên, Quận 7', province: 'TP. Hồ Chí Minh', lat: 10.7289, lng: 106.7192 },
    { name: 'Tủ Quần Áo Chia Sẻ Q3', address: '88 Cách Mạng Tháng 8', province: 'TP. Hồ Chí Minh', lat: 10.7761, lng: 106.6869 },
    { name: 'Xưởng Upcycle Tân Bình', address: '42 Hoàng Hoa Thám', province: 'TP. Hồ Chí Minh', lat: 10.8012, lng: 106.6478 },
    { name: 'ReLoop Hub Hoàn Kiếm', address: '28 Tràng Tiền', province: 'Hà Nội', lat: 21.0251, lng: 105.8569 },
    { name: 'Điểm Thu Gom Cầu Giấy', address: '119 Trần Duy Hưng', province: 'Hà Nội', lat: 21.0079, lng: 105.7955 },
    { name: 'Trạm Tái Chế Đống Đa', address: '54 Nguyễn Chí Thanh', province: 'Hà Nội', lat: 21.0235, lng: 105.8091 },
    { name: 'Điểm Xanh Hai Bà Trưng', address: '191 Bà Triệu', province: 'Hà Nội', lat: 21.0114, lng: 105.8492 },
    { name: 'Tủ Áo Ấm Tây Hồ', address: '65 Xuân Diệu', province: 'Hà Nội', lat: 21.0642, lng: 105.8286 },
    { name: 'Xưởng Vải Xanh Thanh Xuân', address: '72 Nguyễn Trãi', province: 'Hà Nội', lat: 20.9992, lng: 105.8152 },
    { name: 'Trạm Xanh Long Biên', address: '27 Cổ Linh', province: 'Hà Nội', lat: 21.0279, lng: 105.8992 },
    { name: 'ReLoop Hub Hải Châu', address: '91 Bạch Đằng', province: 'Đà Nẵng', lat: 16.0678, lng: 108.2244 },
    { name: 'Điểm Thu Gom Thanh Khê', address: '255 Nguyễn Văn Linh', province: 'Đà Nẵng', lat: 16.0598, lng: 108.2098 },
    { name: 'Trạm Tái Chế Sơn Trà', address: '140 Ngô Quyền', province: 'Đà Nẵng', lat: 16.0771, lng: 108.2345 },
    { name: 'Tủ Chia Sẻ Hội An', address: '42 Phan Châu Trinh', province: 'Đà Nẵng', lat: 15.8794, lng: 108.3282 },
    { name: 'Điểm Xanh Lê Chân', address: '10 Võ Nguyên Giáp', province: 'Hải Phòng', lat: 20.8312, lng: 106.6821 },
    { name: 'Trạm Đồ Cũ Ngô Quyền', address: '122 Lạch Tray', province: 'Hải Phòng', lat: 20.8489, lng: 106.6932 },
    { name: 'ReLoop Hub Ninh Kiều', address: '1 Đại lộ Hòa Bình', province: 'Cần Thơ', lat: 10.0341, lng: 105.7876 },
    { name: 'Điểm Thu Gom Cái Răng', address: '35 Quang Trung', province: 'Cần Thơ', lat: 10.0041, lng: 105.7523 },
    { name: 'Điểm Xanh TP. Huế', address: '50 Hùng Vương', province: 'Huế', lat: 16.4637, lng: 107.5909 },
    { name: 'Trạm Tái Chế Nha Trang', address: '20 Trần Phú', province: 'Khánh Hòa', lat: 12.2388, lng: 109.1967 },
    { name: 'Xưởng Upcycle Đà Lạt', address: '12 Nguyễn Văn Cừ', province: 'Lâm Đồng', lat: 11.9412, lng: 108.4368 },
    { name: 'Điểm Xanh Biên Hòa', address: '110 Phạm Văn Thuận', province: 'Đồng Nai', lat: 10.9574, lng: 106.8427 },
    { name: 'Trạm Thu Gom Quy Nhơn', address: '48 Nguyễn Tất Thành', province: 'Gia Lai', lat: 13.782, lng: 109.2197 },
  ];

  await prisma.recyclePoint.createMany({
    data: recycleDefs.map((r, idx) => ({
      ...r,
      openHours: '08:30 – 20:30 hằng ngày',
      acceptedItems: 'Quần áo cotton, denim, vải vụn sạch, túi vải, giày dép còn tốt',
      qrSecret: `RELOOP-RC-${String(idx + 1).padStart(3, '0')}`,
      isActive: true,
    })),
  });

  const sampleSlugs = new Set(SAMPLE_LISTINGS.map((s) => s.slug));
  const poolForOrders = dbListings.filter(
    (l) => !sampleSlugs.has(l.slug) && l.status === ListingStatus.ACTIVE,
  );

  console.log(
    `  [catalog] ${ALL_CATEGORIES.length} categories, ${brands.length} brands, ${dbListings.length} listings, ${imageRows.length} images, ${recycleDefs.length} recycle points`,
  );

  return {
    categories: Array.from(catMap.entries()).map(([slug, v]) => ({ slug, ...v })),
    listings: dbListings,
    poolForOrders: poolForOrders.map((l) => ({
      ...l,
      isSample: false,
    })) as SeededListing[],
  };
}
