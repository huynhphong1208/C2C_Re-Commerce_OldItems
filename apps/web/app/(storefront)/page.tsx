import Link from 'next/link';
import {
  ArrowRight,
  Leaf,
  PackageCheck,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import {
  ListingCard,
  ListingCardData,
} from '@/components/listing/ListingCard';
import { FlashSaleStrip } from '@/components/marketing/FlashSaleStrip';
import { ForYouSection } from '@/components/recommend/ForYouSection';
import { fetchListings } from '@/lib/catalog-api';

// Ảnh thật từ image-pool.json (Cloudinary bu2csfnm)
const HERO_IMAGES = {
  main: 'https://res.cloudinary.com/bu2csfnm/image/upload/f_auto,q_auto,w_800/v1798546358/reloop/catalog/ao-khoac-jean/01.jpg',
  topRight: 'https://res.cloudinary.com/bu2csfnm/image/upload/f_auto,q_auto,w_800/v1798546424/reloop/catalog/tui-deo-cheo/01.jpg',
  bottomRight: 'https://res.cloudinary.com/bu2csfnm/image/upload/f_auto,q_auto,w_800/v1798546457/reloop/catalog/denim-patchwork/01.jpg',
};

const EDITORIAL_CATEGORIES = [
  {
    name: 'Áo',
    slug: 'ao',
    image: 'https://res.cloudinary.com/bu2csfnm/image/upload/f_auto,q_auto,w_800/v1798546274/reloop/catalog/ao-thun/01.jpg',
  },
  {
    name: 'Quần',
    slug: 'quan',
    image: 'https://res.cloudinary.com/bu2csfnm/image/upload/f_auto,q_auto,w_800/v1798546306/reloop/catalog/quan-jeans/01.jpg',
  },
  {
    name: 'Váy & Đầm',
    slug: 'vay-dam',
    image: 'https://res.cloudinary.com/bu2csfnm/image/upload/f_auto,q_auto,w_800/v1798546339/reloop/catalog/dam-cong-so/01.jpg',
  },
  {
    name: 'Áo khoác',
    slug: 'ao-khoac',
    image: 'https://res.cloudinary.com/bu2csfnm/image/upload/f_auto,q_auto,w_800/v1798546365/reloop/catalog/blazer-vest/01.jpg',
  },
  {
    name: 'Giày',
    slug: 'giay',
    image: 'https://res.cloudinary.com/bu2csfnm/image/upload/f_auto,q_auto,w_800/v1798546392/reloop/catalog/giay-sneaker/01.jpg',
  },
  {
    name: 'Túi xách',
    slug: 'tui-xach',
    image: 'https://res.cloudinary.com/bu2csfnm/image/upload/f_auto,q_auto,w_800/v1798546414/reloop/catalog/tui-tote-vai/01.jpg',
  },
  {
    name: 'Phụ kiện',
    slug: 'phu-kien',
    image: 'https://res.cloudinary.com/bu2csfnm/image/upload/f_auto,q_auto,w_800/v1798546449/reloop/catalog/kinh-khan/01.jpg',
  },
  {
    name: 'Đồ Upcycle',
    slug: 'do-upcycle',
    image: 'https://res.cloudinary.com/bu2csfnm/image/upload/f_auto,q_auto,w_800/v1798546472/reloop/catalog/ao-custom/01.jpg',
  },
];

const ESCROW_STEPS = [
  {
    step: '01',
    title: 'Thanh toán vào Escrow',
    desc: 'ReLoop giữ hộ tiền thanh toán an toàn qua VNPay / VietQR.',
    Icon: ShieldCheck,
  },
  {
    step: '02',
    title: 'Nhận & kiểm hàng 72h',
    desc: 'Đúng mô tả mới xác nhận. Sai tình trạng được mở khiếu nại.',
    Icon: PackageCheck,
  },
  {
    step: '03',
    title: 'Giải ngân minh bạch',
    desc: 'Người bán nhận tiền vào ví sau khi đơn hoàn tất.',
    Icon: Wallet,
  },
];

// Dữ liệu khung N1 dùng ảnh thật từ Cloudinary – N2 nối trực tiếp GET /api/v1/listings
const FEATURED_LISTINGS: ListingCardData[] = [
  {
    id: 1,
    slug: 'ao-khoac-jean-levis-vintage-size-m-1',
    title: "Áo khoác jean Levi's Trucker vintage",
    price: 590000,
    originalPrice: 1850000,
    conditionGrade: 'LIKE_NEW',
    size: 'M',
    province: 'TP. Hồ Chí Minh',
    imageUrl: 'https://res.cloudinary.com/bu2csfnm/image/upload/f_auto,q_auto,w_800/v1798546359/reloop/catalog/ao-khoac-jean/02.jpg',
  },
  {
    id: 2,
    slug: 'quan-jeans-uniqlo-ong-dung-size-30-2',
    title: 'Quần jeans Uniqlo ống đứng xanh nhạt',
    price: 260000,
    originalPrice: 799000,
    conditionGrade: 'GOOD',
    size: '30',
    province: 'TP. Hồ Chí Minh',
    imageUrl: 'https://res.cloudinary.com/bu2csfnm/image/upload/f_auto,q_auto,w_800/v1798546307/reloop/catalog/quan-jeans/02.jpg',
  },
  {
    id: 3,
    slug: 'ao-so-mi-linen-cos-xanh-olive-size-m-7',
    title: 'Áo sơ mi linen COS form rộng',
    price: 420000,
    originalPrice: 1950000,
    conditionGrade: 'LIKE_NEW',
    size: 'M',
    province: 'Hà Nội',
    imageUrl: 'https://res.cloudinary.com/bu2csfnm/image/upload/f_auto,q_auto,w_800/v1798546281/reloop/catalog/ao-so-mi/01.jpg',
  },
  {
    id: 4,
    slug: 'blazer-zara-oversize-mau-be-size-s-4',
    title: 'Blazer Zara oversize màu be',
    price: 450000,
    originalPrice: 1699000,
    conditionGrade: 'LIKE_NEW',
    size: 'S',
    province: 'TP. Hồ Chí Minh',
    imageUrl: 'https://res.cloudinary.com/bu2csfnm/image/upload/f_auto,q_auto,w_800/v1798546366/reloop/catalog/blazer-vest/02.jpg',
  },
  {
    id: 5,
    slug: 'giay-sneaker-nike-air-force-1-trang-41-5',
    title: 'Sneaker Nike Air Force 1 Low trắng',
    price: 920000,
    originalPrice: 2900000,
    conditionGrade: 'GOOD',
    size: '41',
    province: 'Đà Nẵng',
    imageUrl: 'https://res.cloudinary.com/bu2csfnm/image/upload/f_auto,q_auto,w_800/v1798546393/reloop/catalog/giay-sneaker/03.jpg',
  },
  {
    id: 6,
    slug: 'tui-deo-cheo-charles-keith-den-6',
    title: 'Túi đeo chéo Charles & Keith khóa vàng',
    price: 680000,
    originalPrice: 1790000,
    conditionGrade: 'LIKE_NEW',
    size: 'Free',
    province: 'TP. Hồ Chí Minh',
    imageUrl: 'https://res.cloudinary.com/bu2csfnm/image/upload/f_auto,q_auto,w_800/v1798546425/reloop/catalog/tui-deo-cheo/02.jpg',
  },
  {
    id: 7,
    slug: 'ao-len-mango-co-tron-nau-nhat-size-s-17',
    title: 'Áo len Mango cổ tròn màu nâu',
    price: 240000,
    originalPrice: 890000,
    conditionGrade: 'NEW_TAG',
    size: 'S',
    province: 'Đà Lạt',
    imageUrl: 'https://res.cloudinary.com/bu2csfnm/image/upload/f_auto,q_auto,w_800/v1798546294/reloop/catalog/ao-len/01.jpg',
  },
  {
    id: 8,
    slug: 'tui-tote-denim-patchwork-upcycle-9',
    title: 'Túi tote denim patchwork thủ công',
    price: 290000,
    originalPrice: null,
    conditionGrade: 'UPCYCLED',
    size: 'L',
    province: 'TP. Hồ Chí Minh',
    imageUrl: 'https://res.cloudinary.com/bu2csfnm/image/upload/f_auto,q_auto,w_800/v1798546458/reloop/catalog/denim-patchwork/02.jpg',
  },
];

export default async function HomePage() {
  const liveRes = await fetchListings({ sort: 'newest', pageSize: '8' });
  const liveListings: ListingCardData[] =
    liveRes.data.length > 0
      ? liveRes.data.map((item) => ({
          id: item.id,
          slug: item.slug,
          title: item.title,
          price: item.price,
          originalPrice: item.originalPrice,
          conditionGrade: item.conditionGrade,
          size: item.size,
          province: item.province,
          imageUrl:
            item.images?.[0]?.url ??
            'https://res.cloudinary.com/bu2csfnm/image/upload/f_auto,q_auto,w_800/v1798546358/reloop/catalog/ao-khoac-jean/01.jpg',
        }))
      : FEATURED_LISTINGS;

  return (
    <div className="space-y-14 pb-8 md:space-y-20">
      {/* Editorial Split Hero */}
      <section className="border-b border-border bg-card">
        <div className="container grid items-center gap-8 py-8 md:grid-cols-12 md:gap-12 md:py-12">
          <div className="space-y-6 md:col-span-5">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
              C2C Re-Commerce · Ký quỹ Escrow
            </p>
            <h1 className="text-3xl font-bold leading-[1.15] tracking-tight text-foreground sm:text-4xl lg:text-[44px]">
              Tủ đồ cũ chọn lọc. Giao dịch không rủi ro.
            </h1>
            <p className="max-w-md text-[15px] leading-relaxed text-muted-foreground">
              Mua và bán thời trang đã qua sử dụng với tiền giữ hộ Escrow 72 giờ,
              chuẩn hóa tình trạng và kiểm duyệt từng tin đăng.
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-1">
              <Link
                href="/tim-kiem"
                className="inline-flex h-11 items-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground transition hover:bg-primary-hover"
              >
                Khám phá ngay
                <ArrowRight className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              </Link>
              <Link
                href="/kenh-nguoi-ban/dang-tin"
                className="text-sm font-semibold text-foreground underline underline-offset-4 transition hover:text-primary"
              >
                Đăng bán món đồ đầu tiên
              </Link>
            </div>
          </div>

          {/* Asymmetric real-photo collage */}
          <div className="grid grid-cols-12 gap-3 md:col-span-7 md:gap-4">
            <div className="col-span-7 overflow-hidden rounded-xl bg-secondary aspect-[4/5]">
              <img
                src={HERO_IMAGES.main}
                alt="Áo khoác denim secondhand tuyển chọn"
                className="h-full w-full object-cover"
              />
            </div>
            <div className="col-span-5 flex flex-col gap-3 md:gap-4">
              <div className="flex-1 overflow-hidden rounded-xl bg-secondary aspect-[4/3]">
                <img
                  src={HERO_IMAGES.topRight}
                  alt="Túi xách đã qua sử dụng tình trạng như mới"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="flex-1 overflow-hidden rounded-xl bg-secondary aspect-[4/3]">
                <img
                  src={HERO_IMAGES.bottomRight}
                  alt="Sản phẩm denim patchwork tái chế"
                  className="h-full w-full object-cover"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Editorial Categories */}
      <section className="container space-y-5">
        <div className="flex items-end justify-between border-b border-border pb-3">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-foreground md:text-2xl">
              Mua theo danh mục
            </h2>
          </div>
          <Link
            href="/tim-kiem"
            className="text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            Xem tất cả
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
          {EDITORIAL_CATEGORIES.map((cat) => (
            <Link
              key={cat.slug}
              href={`/danh-muc/${cat.slug}`}
              className="group relative aspect-[3/4] overflow-hidden rounded-lg bg-secondary"
            >
              <img
                src={cat.image}
                alt={cat.name}
                loading="lazy"
                className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
              />
              <div
                className="absolute inset-0 bg-gradient-to-t from-[#1F2933]/80 via-[#1F2933]/10 to-transparent"
                aria-hidden="true"
              />
              <span className="absolute bottom-2.5 left-2.5 right-2.5 text-sm font-semibold text-white">
                {cat.name}
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Flash Sale từ TV3 (tự ẩn nếu không có campaign đang chạy) */}
      <div className="container">
        <FlashSaleStrip />
      </div>

      {/* Mới đăng */}
      <section className="container space-y-5">
        <div className="flex items-end justify-between border-b border-border pb-3">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-foreground md:text-2xl">
              Vừa lên kệ
            </h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Các món đồ đơn chiếc đã qua kiểm duyệt tình trạng
            </p>
          </div>
          <Link
            href="/tim-kiem?sort=newest"
            className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            Xem thêm
            <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 md:gap-x-5 md:gap-y-8 lg:grid-cols-4">
          {liveListings.map((item) => (
            <ListingCard key={item.id} listing={item} />
          ))}
        </div>
      </section>

      {/* Clean horizontal Escrow commitment strip (no box-soup) */}
      <section className="border-y border-border bg-card">
        <div className="container grid gap-8 py-10 md:grid-cols-3 md:gap-10">
          {ESCROW_STEPS.map(({ step, title, desc, Icon }) => (
            <div key={step} className="flex items-start gap-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-escrow-soft text-escrow">
                <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
              </span>
              <div className="space-y-1">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-escrow tabular-price">
                  Bước {step}
                </p>
                <h3 className="text-sm font-semibold text-foreground">{title}</h3>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {desc}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* AI: Gợi ý cho bạn */}
      <ForYouSection />

      {/* Circular economy editorial callout */}
      <section className="container">
        <div className="grid overflow-hidden rounded-2xl border border-border bg-card md:grid-cols-12">
          <div className="aspect-[16/10] bg-secondary md:col-span-6 md:aspect-auto">
            <img
              src="https://res.cloudinary.com/bu2csfnm/image/upload/f_auto,q_auto,w_800/v1798546465/reloop/catalog/tui-tai-che/01.jpg"
              alt="Tái chế thời trang và thu gom quần áo cũ"
              loading="lazy"
              className="h-full w-full object-cover"
            />
          </div>
          <div className="flex flex-col justify-center gap-4 p-7 md:col-span-6 md:p-12">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary">
              <Leaf className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              Kinh tế tuần hoàn
            </span>
            <h2 className="text-2xl font-bold leading-snug tracking-tight text-foreground md:text-3xl">
              Mỗi chiếc quần jeans cũ tiết kiệm ~33,4 kg CO₂
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Không chỉ mua bán lại — những món đồ không còn phù hợp có thể mang
              đến mạng lưới điểm thu gom tái chế để tích Điểm Xanh đổi voucher.
            </p>
            <div className="pt-1">
              <Link
                href="/diem-tai-che"
                className="inline-flex items-center gap-2 rounded-full border border-primary px-5 py-2.5 text-sm font-semibold text-primary transition hover:bg-primary hover:text-primary-foreground"
              >
                Tìm điểm tái chế gần bạn
                <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
