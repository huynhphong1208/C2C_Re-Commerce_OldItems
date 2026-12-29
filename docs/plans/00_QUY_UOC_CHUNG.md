# 00 – QUY ƯỚC CHUNG & HỢP ĐỒNG GIAO TIẾP (CẢ 3 THÀNH VIÊN PHẢI ĐỌC)
**Dự án:** ReLoop – Sàn C2C Re-commerce đồ cũ & thời trang tái chế có Escrow
**Stack:** Next.js 14 (App Router, TS, Tailwind, shadcn/ui) · NestJS 10 · PostgreSQL 16 + Prisma 6 · Apache ECharts · Socket.IO
**Thời gian:** 5 ngày (N1 → N5) · **Nhân sự:** 3 người

> [!IMPORTANT]
> Nguyên tắc vàng để **không đụng nhau**:
> 1. **Mỗi file/thư mục có đúng 1 chủ sở hữu** (bảng Mục 3). Muốn sửa file của người khác → nhắn chủ sở hữu hoặc mở PR nhỏ và tag họ review.
> 2. **Schema DB, enum, hằng số nghiệp vụ, tên sự kiện, chữ ký interface được CHỐT ở N1** (Mục 5–8). Sau N1, mọi thay đổi phải báo cả nhóm.
> 3. Module giao tiếp qua **interface + domain event**, KHÔNG import service nội bộ của người khác (ngoại lệ là các interface ghi ở Mục 7).

---

## 1. Phân vai tổng quát (chia theo "lát dọc" full-stack)

| Thành viên | Mảng (vertical slice) | Nhánh chính | File plan |
|---|---|---|---|
| **TV1** | **Giao dịch & Escrow**: Auth/Bảo mật, Giỏ hàng, Checkout, Thanh toán VNPay/VietQR, Escrow + sổ cái, Vòng đời đơn, Khiếu nại, Ví/Rút tiền, PDF/QR chứng từ, Audit log | `tv1/core-escrow` | [TV1_CORE_ESCROW.md](./TV1_CORE_ESCROW.md) |
| **TV2** | **Danh mục & Tương tác**: Design system + Layout, Đăng tin/Duyệt tin, Tìm kiếm & lọc, PDP, Shop, Bản đồ (gần tôi, điểm tái chế, MapPicker), Chat + Offer realtime, Thông báo, Đánh giá, AI gợi ý & định giá | `tv2/catalog-engagement` | [TV2_CATALOG_ENGAGEMENT.md](./TV2_CATALOG_ENGAGEMENT.md) |
| **TV3** | **Tăng trưởng & Phân tích**: Event tracking/UTM, Voucher/Flash sale/Campaign, Referral, Điểm Xanh, Email tự động, SEO kỹ thuật + Blog, Seed dữ liệu 6 tháng, Dashboard ECharts, Deploy, Lighthouse, tổng hợp báo cáo & video | `tv3/growth-analytics` | [TV3_GROWTH_ANALYTICS.md](./TV3_GROWTH_ANALYTICS.md) |

### Lộ trình tổng 5 ngày (mỗi ngày = 1 nhóm việc)

| Ngày | TV1 – Giao dịch | TV2 – Danh mục | TV3 – Tăng trưởng |
|---|---|---|---|
| **N1** | Dựng monorepo (xong trước 10:30) + Auth & Bảo mật | Design system, Layout + API Listing/Category | Tracking/UTM + Voucher/Campaign |
| **N2** | Giỏ hàng, Checkout, Thanh toán, Sổ cái | Tìm kiếm/Lọc, PDP, Shop, Đăng tin, Duyệt tin | Seed dữ liệu 6 tháng + thống kê |
| **N3** | Vòng đời đơn + Escrow + Cron + PDF/QR | Bản đồ (MapPicker, gần tôi, điểm tái chế) + Đánh giá/Uy tín | Dashboard ECharts 3 trang |
| **N4** | Khiếu nại + Ví/Rút tiền + Admin tài chính | Realtime Chat/Offer/Thông báo + AI | SEO + Blog + Landing + Referral + Email + Điểm Xanh |
| **N5** | Kiểm thử bảo mật, ráp nối, viết báo cáo | Responsive, tối ưu Lighthouse, ráp nối, báo cáo | Deploy, Lighthouse, k6, gộp báo cáo, video demo |

---

## 2. Cấu trúc repository (monorepo pnpm)

```
reloop/
├─ apps/
│  ├─ api/                     # NestJS – cổng 4000, prefix /api/v1
│  │  ├─ prisma/
│  │  │  ├─ schema/            # Prisma multi-file schema (mỗi người 1 file)
│  │  │  │  ├─ base.prisma     # generator + datasource (TV1)
│  │  │  │  ├─ auth.prisma     # TV1
│  │  │  │  ├─ order.prisma    # TV1
│  │  │  │  ├─ catalog.prisma  # TV2
│  │  │  │  └─ growth.prisma   # TV3
│  │  │  └─ seed/              # TV3 (seed lớn) – mỗi người có thể thêm fixtures/<tên>.ts
│  │  └─ src/
│  │     ├─ common/            # TV1: guards, decorators, interceptors, filters
│  │     ├─ prisma/            # TV1: PrismaService
│  │     ├─ contracts/         # Interface dùng chung (Mục 7) – TV1 tạo N1, chủ interface implement
│  │     ├─ modules/
│  │     │  ├─ auth, users, cart, checkout, payments, orders, escrow, ledger,
│  │     │  │  shipping, disputes, wallet, documents, audit        # TV1
│  │     │  ├─ catalog, listings, uploads, moderation, geo, recycle,
│  │     │  │  offers, chat, notifications, reviews, recommend   # TV2
│  │     │  └─ tracking, vouchers, campaigns, referrals, green-points,
│  │     │     mail, blog, analytics, seo                         # TV3
│  │     └─ app.module.ts      # TV1 đăng ký SẴN tất cả module rỗng ở N1 → không ai sửa nữa
│  └─ web/                     # Next.js – cổng 3000
│     ├─ app/                  # route theo bảng sở hữu Mục 3
│     ├─ components/ui/        # shadcn – TV2 cài TOÀN BỘ component cần dùng ở N1
│     ├─ components/layout/    # TV2
│     ├─ components/<module>/  # mỗi người thư mục của mình
│     ├─ lib/api.ts            # TV1 – fetch wrapper (cookie + CSRF)
│     ├─ lib/auth.ts, hooks/useAuth.ts   # TV1
│     ├─ lib/socket.ts         # TV2
│     ├─ lib/tracking.ts       # TV3 (N1 tạo stub no-op ngay khi dựng repo)
│     ├─ lib/seo.ts, components/seo/JsonLd.tsx  # TV3 (stub N1)
│     └─ middleware.ts         # TV3 (bắt UTM, referral)
├─ packages/shared/            # enum, nhãn tiếng Việt, hằng số nghiệp vụ, tên event
│  └─ src/{enums.ts, labels.ts, business-rules.ts, events.ts, provinces.ts, types.ts}
├─ docker-compose.yml          # postgres:16 (+ mailpit để test email)
├─ .env.example
└─ docs/
```

**Lệnh khởi tạo (TV1 chạy sáng N1):**
```bash
pnpm dlx create-next-app@14 apps/web --ts --tailwind --app --eslint --src-dir=false --import-alias "@/*"
pnpm dlx @nestjs/cli new apps/api --package-manager pnpm --skip-git
# Prisma >= 6.7 hỗ trợ multi-file schema: trong apps/api/package.json thêm
#   "prisma": { "schema": "prisma/schema", "seed": "ts-node prisma/seed/index.ts" }
docker compose up -d
```

---

## 3. Bảng sở hữu file (OWNERSHIP)

### 3.1 Next.js routes (`apps/web/app`)
| Route | Chủ sở hữu | Mô tả |
|---|---|---|
| `/` (trang chủ), `/danh-muc/[slug]`, `/tim-kiem`, `/san-pham/[slug]`, `/shop/[username]`, `/gan-toi`, `/diem-tai-che` | **TV2** | Storefront |
| `/kenh-nguoi-ban/tin-dang`, `/kenh-nguoi-ban/dang-tin`, `/tai-khoan/tin-nhan`, `/tai-khoan/thong-bao` | **TV2** | |
| `/admin/duyet-tin`, `/admin/danh-muc` | **TV2** | |
| `layout.tsx` gốc, `(storefront)/layout.tsx`, `admin/layout.tsx`, `kenh-nguoi-ban/layout.tsx`, `tai-khoan/layout.tsx` | **TV2** | Header/Footer/Sidebar – **menu điền sẵn link của cả 3 người ở N1** |
| `/dang-nhap`, `/dang-ky`, `/quen-mat-khau`, `/gio-hang`, `/thanh-toan`, `/thanh-toan/ket-qua` | **TV1** | |
| `/tai-khoan/don-mua/[code]`, `/tai-khoan/vi`, `/tai-khoan/ho-so`, `/kenh-nguoi-ban/don-ban/[code]`, `/verify/[code]` | **TV1** | |
| `/admin/khieu-nai`, `/admin/rut-tien`, `/admin/nguoi-dung`, `/admin/nhat-ky` | **TV1** | |
| `/admin/dashboard/*` (tong-quan, escrow, an-toan), `/admin/marketing/*` (voucher, campaign, referral) | **TV3** | |
| `/blog`, `/blog/[slug]`, `/campaign/[slug]`, `/r/[code]`, `/tai-khoan/diem-xanh`, `sitemap.ts`, `robots.ts`, `middleware.ts` | **TV3** | |

### 3.2 Component dùng chéo (chủ sở hữu viết, người khác chỉ IMPORT)
| Component / lib | Chủ | Người dùng |
|---|---|---|
| `components/ui/*` (shadcn), `components/layout/*`, `ListingCard`, `ConditionBadge`, `PriceTag` | TV2 | TV1, TV3 |
| `components/map/MapPicker.tsx` (`onChange({lat,lng,address,province})`) | TV2 | TV1 (checkout, địa chỉ) |
| `lib/socket.ts`, `components/notify/NotificationBell.tsx` | TV2 | TV1 |
| `lib/api.ts`, `hooks/useAuth.ts`, `components/auth/RequireAuth.tsx` | TV1 | TV2, TV3 |
| `components/order/EscrowBadge.tsx` ("🛡️ Được bảo vệ bởi ReLoop Escrow") | TV1 | TV2 (PDP) |
| `lib/tracking.ts` (`track(name, props)`) | TV3 | TV1, TV2 |
| `lib/seo.ts` (`buildMetadata`, `productJsonLd`, `breadcrumbJsonLd`), `components/seo/JsonLd.tsx` | TV3 | TV2 (PDP, danh mục) |
| `components/marketing/FlashSaleStrip.tsx`, `VoucherInput.tsx` | TV3 | TV2 (trang chủ), TV1 (checkout) |

---

## 4. Quy trình Git

```mermaid
flowchart LR
    main["main - bản nộp, chỉ merge N5"] --- develop["develop - tích hợp hằng ngày"]
    develop --> t1["tv1/core-escrow"]
    develop --> t2["tv2/catalog-engagement"]
    develop --> t3["tv3/growth-analytics"]
```

- `main`: protected, chỉ merge từ `release/v1.0` vào N5.
- `develop`: protected, chỉ merge qua **Pull Request**, cần 1 người review (xoay vòng: TV1→TV2→TV3→TV1).
- Mỗi người làm trên **nhánh của mình**; được tạo nhánh con theo ngày nếu muốn: `tv1/n2-checkout-payment` → PR vào `tv1/core-escrow`.
- **Nhịp hằng ngày:**
  - 08:30 – Họp 15 phút: hôm qua xong gì, hôm nay làm gì, có cần đổi contract không.
  - Đầu ngày: `git fetch && git rebase origin/develop` (hoặc merge) vào nhánh mình.
  - **13:30** – PR giữa ngày (tùy chọn) nếu có thứ người khác cần.
  - **21:00** – PR cuối ngày vào `develop` (bắt buộc), review chéo, merge trước 22:30.
- **Commit convention:** `feat(orders): auto-complete after 72h`, `fix(listings): …`, `chore`, `docs`, `test`.
- **Không commit:** `.env`, `node_modules`, thư mục `prisma/migrations` trong N1–N4 (xem 5.2).
- File “nóng” chỉ chủ sở hữu được sửa: `app.module.ts`, `package.json` gốc, `packages/shared/*` (thay đổi cần PR có cả 3 người duyệt), `layout.tsx`.
- Cài thêm thư viện vào `apps/api` hoặc `apps/web`: được phép, nhưng **ghi rõ trong mô tả PR** (xung đột `pnpm-lock.yaml` → chạy lại `pnpm install` rồi commit lockfile).

---

## 5. Cơ sở dữ liệu

### 5.1 Quy ước
- Tiền tệ: **`Int` (VND)**, không dùng float cho tiền.
- Thời gian: `DateTime` lưu UTC, hiển thị theo `Asia/Ho_Chi_Minh`.
- Khóa chính `Int @id @default(autoincrement())` (riêng `Event` dùng `BigInt`).
- Bảng log/phân tích tham chiếu user/listing bằng **cột scalar không khai báo relation** để giảm phụ thuộc chéo giữa các file.

### 5.2 Migration trong 5 ngày
- N1–N4: dùng **`pnpm prisma db push`** (đồng bộ schema, không sinh migration) + `pnpm prisma db seed`.
- N5 (TV3): `prisma migrate dev --name init` để tạo **1 baseline migration duy nhất** cho bản deploy.
- Muốn thêm cột vào file schema của mình: thoải mái. Thêm vào file của người khác: nhắn chủ sở hữu.

### 5.3 Prisma schema CHỐT N1 (TV1 copy vào repo đúng y nguyên)

**`base.prisma` (TV1)**
```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}
```

**`auth.prisma` (TV1)**
```prisma
enum Role { USER MODERATOR ADMIN }
enum KycStatus { NONE PENDING VERIFIED REJECTED }

model User {
  id               Int       @id @default(autoincrement())
  email            String    @unique
  passwordHash     String
  fullName         String
  username         String    @unique
  phone            String?
  phoneVerified    Boolean   @default(false)
  kycStatus        KycStatus @default(NONE)
  role             Role      @default(USER)
  avatarUrl        String?
  bio              String?
  province         String?
  lat              Float?
  lng              Float?
  reputationScore  Float     @default(5)
  riskFlag         Boolean   @default(false)
  isLocked         Boolean   @default(false)
  lockedUntil      DateTime?
  failedLoginCount Int       @default(0)
  tokenVersion     Int       @default(0)
  referralCode     String    @unique
  referredById     Int?
  greenPoints      Int       @default(0)
  createdAt        DateTime  @default(now())
  updatedAt        DateTime  @updatedAt

  addresses        Address[]
  wallet           Wallet?
  listings         Listing[] @relation("SellerListings")
  buyerOrders      Order[]   @relation("BuyerOrders")
  sellerOrders     Order[]   @relation("SellerOrders")
  payments         Payment[]
  cartItems        CartItem[]
  offers           Offer[]   @relation("BuyerOffers")
  reviewsGiven     Review[]  @relation("ReviewAuthor")
  reviewsReceived  Review[]  @relation("ReviewTarget")
}

model Address {
  id           Int     @id @default(autoincrement())
  userId       Int
  user         User    @relation(fields: [userId], references: [id], onDelete: Cascade)
  receiverName String
  phone        String
  province     String
  district     String?
  ward         String?
  street       String
  lat          Float
  lng          Float
  isDefault    Boolean @default(false)
}

model LoginLog {
  id        Int      @id @default(autoincrement())
  userId    Int?
  email     String
  ip        String
  userAgent String?
  success   Boolean
  reason    String?  // WRONG_PASSWORD | LOCKED | NOT_FOUND | OK
  createdAt DateTime @default(now())
  @@index([createdAt])
  @@index([ip])
}

model AuditLog {
  id        Int      @id @default(autoincrement())
  actorId   Int?
  action    String   // LOGIN, CHANGE_PASSWORD, RESOLVE_DISPUTE, APPROVE_WITHDRAWAL, UPDATE_FEE, ...
  entity    String
  entityId  String?
  before    Json?
  after     Json?
  ip        String?
  createdAt DateTime @default(now())
  @@index([action, createdAt])
}
```

**`order.prisma` (TV1)**
```prisma
enum OrderStatus {
  PENDING_PAYMENT PAID_HELD SHIPPED DELIVERED DISPUTED COMPLETED RELEASED
  CANCELLED CANCELLED_REFUNDED REFUNDED PARTIAL_REFUND
}
enum PaymentProvider { VNPAY PAYOS WALLET }
enum PaymentStatus { PENDING SUCCESS FAILED }
enum EscrowStatus { HELD RELEASED REFUNDED PARTIAL_REFUNDED }
enum LedgerAccount { BUYER_EXTERNAL ESCROW_HOLDING SELLER_WALLET BUYER_WALLET PLATFORM_REVENUE PAYOUT_EXTERNAL }
enum DisputeReason { NOT_RECEIVED NOT_AS_DESCRIBED COUNTERFEIT DAMAGED MISSING_PARTS }
enum DisputeStatus { OPEN SELLER_RESPONDED UNDER_REVIEW RESOLVED_REFUND RESOLVED_PARTIAL RESOLVED_REJECT }
enum WithdrawalStatus { PENDING APPROVED REJECTED }

model CartItem {
  id        Int      @id @default(autoincrement())
  userId    Int
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  listingId Int
  listing   Listing  @relation(fields: [listingId], references: [id], onDelete: Cascade)
  offerId   Int?     // nếu mua theo giá offer đã chấp nhận
  createdAt DateTime @default(now())
  @@unique([userId, listingId])
}

model Payment {
  id             Int             @id @default(autoincrement())
  code           String          @unique   // vnp_TxnRef
  buyerId        Int
  buyer          User            @relation(fields: [buyerId], references: [id])
  provider       PaymentProvider
  amount         Int
  providerTxnId  String?         @unique
  status         PaymentStatus   @default(PENDING)
  signatureValid Boolean?
  rawPayload     Json?
  failureReason  String?
  paidAt         DateTime?
  createdAt      DateTime        @default(now())
  orders         Order[]
  @@index([status, createdAt])
}

model Order {
  id                 Int          @id @default(autoincrement())
  code               String       @unique   // RL2612290001
  paymentId          Int
  payment            Payment      @relation(fields: [paymentId], references: [id])
  buyerId            Int
  buyer              User         @relation("BuyerOrders", fields: [buyerId], references: [id])
  sellerId           Int
  seller             User         @relation("SellerOrders", fields: [sellerId], references: [id])
  addressSnapshot    Json
  province           String       // tỉnh người mua – phục vụ Geo-map
  subtotal           Int
  shippingFee        Int
  protectionFee      Int
  discount           Int          @default(0)
  commissionRate     Float
  commission         Int          @default(0)
  total              Int
  status             OrderStatus  @default(PENDING_PAYMENT)
  voucherCode        String?
  utmSource          String?
  utmMedium          String?
  utmCampaign        String?
  deviceType         String?
  shipDeadline       DateTime?
  deliveredAt        DateTime?
  inspectionDeadline DateTime?
  completedAt        DateTime?
  releasedAt         DateTime?
  cancelledAt        DateTime?
  cancelReason       String?
  createdAt          DateTime     @default(now())
  updatedAt          DateTime     @updatedAt
  items              OrderItem[]
  history            OrderStatusHistory[]
  shipment           Shipment?
  escrow             Escrow?
  dispute            Dispute?
  @@index([status])
  @@index([createdAt])
  @@index([sellerId])
  @@index([buyerId])
}

model OrderItem {
  id            Int     @id @default(autoincrement())
  orderId       Int
  order         Order   @relation(fields: [orderId], references: [id], onDelete: Cascade)
  listingId     Int
  listing       Listing @relation(fields: [listingId], references: [id])
  titleSnapshot String
  priceSnapshot Int
  offerId       Int?
}

model OrderStatusHistory {
  id         Int          @id @default(autoincrement())
  orderId    Int
  order      Order        @relation(fields: [orderId], references: [id], onDelete: Cascade)
  fromStatus OrderStatus?
  toStatus   OrderStatus
  actorId    Int?         // null = SYSTEM (cron)
  note       String?
  createdAt  DateTime     @default(now())
}

model Shipment {
  id            Int       @id @default(autoincrement())
  orderId       Int       @unique
  order         Order     @relation(fields: [orderId], references: [id], onDelete: Cascade)
  carrier       String    // GHN_MOCK | GHTK_MOCK | MEETUP
  trackingCode  String
  handoverToken String    @unique   // nội dung QR bàn giao
  distanceKm    Float
  weightG       Int
  shippedAt     DateTime  @default(now())
  deliveredAt   DateTime?
}

model Escrow {
  id             Int           @id @default(autoincrement())
  orderId        Int           @unique
  order          Order         @relation(fields: [orderId], references: [id], onDelete: Cascade)
  amountHeld     Int
  refundedAmount Int           @default(0)
  status         EscrowStatus  @default(HELD)
  heldAt         DateTime      @default(now())
  releasedAt     DateTime?
  entries        LedgerEntry[]
}

model LedgerEntry {
  id        Int           @id @default(autoincrement())
  txnGroup  String        // mọi bút toán của 1 nghiệp vụ dùng chung mã → tổng Nợ = tổng Có
  escrowId  Int?
  escrow    Escrow?       @relation(fields: [escrowId], references: [id])
  userId    Int?
  account   LedgerAccount
  debit     Int           @default(0)
  credit    Int           @default(0)
  memo      String
  createdAt DateTime      @default(now())
  @@index([txnGroup])
  @@index([account, createdAt])
}

model Dispute {
  id                Int               @id @default(autoincrement())
  orderId           Int               @unique
  order             Order             @relation(fields: [orderId], references: [id], onDelete: Cascade)
  openedById        Int
  reason            DisputeReason
  description       String
  status            DisputeStatus     @default(OPEN)
  sellerResponse    String?
  sellerProposal    Int?              // số tiền người bán đề xuất hoàn
  sellerRespondedAt DateTime?
  resolution        String?
  refundAmount      Int?
  resolvedById      Int?
  sellerDeadline    DateTime
  slaDeadline       DateTime
  createdAt         DateTime          @default(now())
  resolvedAt        DateTime?
  evidences         DisputeEvidence[]
}

model DisputeEvidence {
  id         Int      @id @default(autoincrement())
  disputeId  Int
  dispute    Dispute  @relation(fields: [disputeId], references: [id], onDelete: Cascade)
  uploaderId Int
  url        String
  type       String   // IMAGE | VIDEO
  createdAt  DateTime @default(now())
}

model Wallet {
  id          Int          @id @default(autoincrement())
  userId      Int          @unique
  user        User         @relation(fields: [userId], references: [id])
  available   Int          @default(0)
  pending     Int          @default(0)   // tiền mới giải ngân, giữ 24h
  updatedAt   DateTime     @updatedAt
  withdrawals Withdrawal[]
}

model Withdrawal {
  id           Int              @id @default(autoincrement())
  walletId     Int
  wallet       Wallet           @relation(fields: [walletId], references: [id])
  amount       Int
  bankName     String
  bankAccount  String
  accountName  String
  status       WithdrawalStatus @default(PENDING)
  reviewedById Int?
  note         String?
  createdAt    DateTime         @default(now())
  reviewedAt   DateTime?
}
```

**`catalog.prisma` (TV2)**
```prisma
enum ConditionGrade { NEW_TAG LIKE_NEW GOOD FAIR UPCYCLED }
enum ListingStatus { DRAFT PENDING_REVIEW ACTIVE RESERVED SOLD REJECTED HIDDEN }
enum OfferStatus { PENDING ACCEPTED REJECTED COUNTERED EXPIRED USED }

model Category {
  id            Int        @id @default(autoincrement())
  name          String
  slug          String     @unique
  parentId      Int?
  parent        Category?  @relation("CategoryTree", fields: [parentId], references: [id])
  children      Category[] @relation("CategoryTree")
  icon          String?
  co2PerItemKg  Float      @default(0)
  waterPerItemL Float      @default(0)
  listings      Listing[]
}

model Brand {
  id       Int       @id @default(autoincrement())
  name     String    @unique
  slug     String    @unique
  listings Listing[]
}

model Listing {
  id             Int            @id @default(autoincrement())
  sellerId       Int
  seller         User           @relation("SellerListings", fields: [sellerId], references: [id])
  slug           String         @unique
  title          String
  description    String
  searchText     String         @default("")   // tiêu đề+brand+danh mục, bỏ dấu, lowercase
  categoryId     Int
  category       Category       @relation(fields: [categoryId], references: [id])
  brandId        Int?
  brand          Brand?         @relation(fields: [brandId], references: [id])
  size           String?
  color          String?
  material       String?
  measurements   Json?
  conditionGrade ConditionGrade
  defectNote     String?
  price          Int
  originalPrice  Int?
  quantity       Int            @default(1)
  weightG        Int
  lat            Float
  lng            Float
  province       String
  district       String?
  status         ListingStatus  @default(PENDING_REVIEW)
  rejectReason   String?
  reservedUntil  DateTime?
  viewCount      Int            @default(0)
  co2SavedKg     Float          @default(0)
  approvedAt     DateTime?
  soldAt         DateTime?
  createdAt      DateTime       @default(now())
  updatedAt      DateTime       @updatedAt
  images         ListingImage[]
  offers         Offer[]
  cartItems      CartItem[]
  orderItems     OrderItem[]
  conversations  Conversation[]
  @@index([status, categoryId])
  @@index([price])
  @@index([province])
  @@index([sellerId])
}

model ListingImage {
  id        Int     @id @default(autoincrement())
  listingId Int
  listing   Listing @relation(fields: [listingId], references: [id], onDelete: Cascade)
  url       String
  position  Int     @default(0)
  isDefect  Boolean @default(false)
}

model Offer {
  id            Int         @id @default(autoincrement())
  listingId     Int
  listing       Listing     @relation(fields: [listingId], references: [id], onDelete: Cascade)
  buyerId       Int
  buyer         User        @relation("BuyerOffers", fields: [buyerId], references: [id])
  amount        Int
  counterAmount Int?
  status        OfferStatus @default(PENDING)
  expiresAt     DateTime?
  createdAt     DateTime    @default(now())
  updatedAt     DateTime    @updatedAt
  @@index([listingId, buyerId, createdAt])
}

model Conversation {
  id            Int       @id @default(autoincrement())
  listingId     Int?
  listing       Listing?  @relation(fields: [listingId], references: [id])
  buyerId       Int
  sellerId      Int
  lastMessageAt DateTime  @default(now())
  createdAt     DateTime  @default(now())
  messages      Message[]
  @@unique([listingId, buyerId])
}

model Message {
  id             Int          @id @default(autoincrement())
  conversationId Int
  conversation   Conversation @relation(fields: [conversationId], references: [id], onDelete: Cascade)
  senderId       Int
  type           String       @default("TEXT")  // TEXT | OFFER | SYSTEM
  content        String
  offerId        Int?
  flagged        Boolean      @default(false)   // phát hiện SĐT/STK/link ngoài sàn
  readAt         DateTime?
  createdAt      DateTime     @default(now())
}

model Review {
  id        Int      @id @default(autoincrement())
  orderId   Int
  authorId  Int
  author    User     @relation("ReviewAuthor", fields: [authorId], references: [id])
  targetId  Int
  target    User     @relation("ReviewTarget", fields: [targetId], references: [id])
  direction String   // BUYER_TO_SELLER | SELLER_TO_BUYER
  rating    Int
  comment   String?
  images    Json?
  createdAt DateTime @default(now())
  @@unique([orderId, authorId])
}

model Notification {
  id        Int       @id @default(autoincrement())
  userId    Int
  type      String
  title     String
  body      String
  link      String?
  readAt    DateTime?
  createdAt DateTime  @default(now())
  @@index([userId, readAt])
}

model RecyclePoint {
  id            Int     @id @default(autoincrement())
  name          String
  address       String
  province      String
  lat           Float
  lng           Float
  openHours     String?
  acceptedItems String?
  qrSecret      String
  isActive      Boolean @default(true)
}
```

**`growth.prisma` (TV3)**
```prisma
enum VoucherType { PERCENT FIXED FREESHIP }
enum VoucherScope { PLATFORM SHOP }
enum CampaignType { LANDING FLASH_SALE }
enum ReferralStatus { REGISTERED CONVERTED REJECTED }

model Campaign {
  id          Int          @id @default(autoincrement())
  name        String
  slug        String       @unique
  type        CampaignType
  utmSource   String
  utmMedium   String
  utmCampaign String
  heroTitle   String
  heroImage   String?
  content     String?
  startsAt    DateTime
  endsAt      DateTime
  isActive    Boolean      @default(true)
  vouchers    Voucher[]
}

model Voucher {
  id           Int            @id @default(autoincrement())
  code         String         @unique
  name         String
  type         VoucherType
  scope        VoucherScope   @default(PLATFORM)
  sellerId     Int?
  value        Int            // % (PERCENT) hoặc VND
  maxDiscount  Int?
  minOrder     Int            @default(0)
  usageLimit   Int
  usedCount    Int            @default(0)
  perUserLimit Int            @default(1)
  startsAt     DateTime
  endsAt       DateTime
  isActive     Boolean        @default(true)
  campaignId   Int?
  campaign     Campaign?      @relation(fields: [campaignId], references: [id])
  createdAt    DateTime       @default(now())
  usages       VoucherUsage[]
}

model VoucherUsage {
  id        Int      @id @default(autoincrement())
  voucherId Int
  voucher   Voucher  @relation(fields: [voucherId], references: [id])
  userId    Int
  paymentId Int
  discount  Int
  createdAt DateTime @default(now())
  @@index([voucherId, userId])
}

model Referral {
  id         Int            @id @default(autoincrement())
  referrerId Int
  refereeId  Int            @unique
  status     ReferralStatus @default(REGISTERED)
  rewardedAt DateTime?
  createdAt  DateTime       @default(now())
}

model ReferralClick {
  id          Int      @id @default(autoincrement())
  referrerId  Int
  ipHash      String
  userAgent   String?
  fingerprint String?
  createdAt   DateTime @default(now())
  @@index([referrerId, createdAt])
}

model GreenPointTxn {
  id        Int      @id @default(autoincrement())
  userId    Int
  type      String   // PURCHASE | SALE | REVIEW_PHOTO | REFERRAL | RECYCLE_CHECKIN | REDEEM
  points    Int      // âm khi đổi voucher
  refType   String?
  refId     String?
  createdAt DateTime @default(now())
  @@index([userId])
}

model Event {
  id          BigInt   @id @default(autoincrement())
  sessionId   String
  userId      Int?
  name        String
  listingId   Int?
  orderId     Int?
  pageUrl     String
  referrer    String?
  utmSource   String?
  utmMedium   String?
  utmCampaign String?
  deviceType  String   // mobile | desktop | tablet
  value       Int?
  props       Json?
  ipHash      String?
  createdAt   DateTime @default(now())
  @@index([name, createdAt])
  @@index([utmSource, createdAt])
  @@index([sessionId])
}

model BlogPost {
  id              Int       @id @default(autoincrement())
  slug            String    @unique
  title           String
  excerpt         String
  content         String
  coverImage      String?
  tags            String[]
  metaTitle       String?
  metaDescription String?
  viewCount       Int       @default(0)
  publishedAt     DateTime?
  createdAt       DateTime  @default(now())
}

model EmailLog {
  id        Int      @id @default(autoincrement())
  to        String
  template  String
  status    String   // SENT | FAILED
  error     String?
  createdAt DateTime @default(now())
}
```

---

## 6. Hằng số nghiệp vụ – `packages/shared/src/business-rules.ts` (TV1 tạo N1)

```ts
export const BR = {
  RESERVE_MINUTES: 15,              // BR-31 khóa hàng khi checkout
  SHIP_DEADLINE_HOURS: 48,          // BR-43
  INSPECTION_HOURS: 72,             // BR-44
  SELLER_DISPUTE_RESPONSE_HOURS: 48,// BR-52
  DISPUTE_SLA_DAYS: 5,              // BR-53
  PAYOUT_HOLD_HOURS: 24,            // BR-46
  COMMISSION_RATE: 0.08,            // BR-45
  NEW_SELLER_COMMISSION_RATE: 0.05, // 30 ngày đầu
  NEW_SELLER_DAYS: 30,
  PROTECTION_FEE: { RATE: 0.02, MIN: 3000, MAX: 30000 }, // BR-33
  WITHDRAW: { MIN: 50000, MAX_PER_DAY: 3 },
  OFFER: { MIN_RATIO: 0.5, MAX_PER_24H: 3, ACCEPT_VALID_HOURS: 24 },
  LISTING: { MIN_IMAGES: 3, MAX_IMAGES: 10, MIN_PRICE: 10000, MAX_PRICE: 50000000, UNVERIFIED_MAX_ACTIVE: 5 },
  LOGIN: { MAX_FAILED: 5, LOCK_MINUTES: 15 },
  RISK_DISPUTE_LOST_30D: 3,
  GREEN_POINTS: { PER_10K_PURCHASE: 1, SALE: 20, REVIEW_PHOTO: 5, REFERRAL: 50, RECYCLE_CHECKIN: 30, REDEEM_500_TO_VND: 20000 },
  SHIPPING: {
    LOCAL_KM: 30, REGION_KM: 300,
    BASE: { LOCAL: 15000, REGION: 25000, FAR: 32000 },
    STEP_PER_500G: { LOCAL: 2500, REGION: 4000, FAR: 5000 },
  },
} as const;
```
> TV3 dùng **chính các hằng số này** khi sinh dữ liệu seed → dữ liệu khớp nghiệp vụ của TV1.

`enums.ts` + `labels.ts` (nhãn tiếng Việt + màu badge cho OrderStatus, ConditionGrade, ListingStatus…) – TV1 tạo N1 (copy enum từ schema). `provinces.ts` – TV3 tạo N1 (danh sách tỉnh **khớp đúng tên trong file GeoJSON** của Dashboard; khuyến nghị 34 tỉnh/thành sau sắp xếp 07/2025 nếu có GeoJSON phù hợp, nếu không dùng 63 tỉnh – TV3 chốt và thông báo trước 12:00 N1).

---

## 7. Interface dùng chéo (backend) – `apps/api/src/contracts/`

TV1 tạo file interface + **stub** sáng N1; chủ interface thay stub bằng bản thật.

```ts
// contracts/voucher.contract.ts   — CHỦ: TV3 | NGƯỜI DÙNG: TV1 (checkout)
export interface VoucherQuoteInput { code: string; userId: number; subtotal: number; shippingFee: number; sellerId?: number }
export interface VoucherQuoteResult { valid: boolean; voucherId?: number; discount: number; reason?: string }
export interface IVoucherService {
  quote(input: VoucherQuoteInput): Promise<VoucherQuoteResult>;
  consume(voucherId: number, userId: number, paymentId: number, discount: number, tx: Prisma.TransactionClient): Promise<void>;
  release(paymentId: number): Promise<void>; // thanh toán thất bại → trả lượt dùng
}
export const VOUCHER_SERVICE = Symbol('VOUCHER_SERVICE');
// Stub N1: quote() → { valid:false, discount:0, reason:'NOT_IMPLEMENTED' }

// contracts/green-points.contract.ts — CHỦ: TV3 | NGƯỜI DÙNG: TV2 (check-in điểm tái chế)
export interface IGreenPointService { award(userId: number, type: string, points: number, refType?: string, refId?: string): Promise<void> }
export const GREEN_POINT_SERVICE = Symbol('GREEN_POINT_SERVICE');

// contracts/shipping.contract.ts — CHỦ: TV1 | NGƯỜI DÙNG: TV2 (ước tính phí ship ở PDP)
export interface IShippingService { quote(from: {lat:number;lng:number}, to: {lat:number;lng:number}, weightG: number): { fee: number; distanceKm: number; zone: 'LOCAL'|'REGION'|'FAR' } }
export const SHIPPING_SERVICE = Symbol('SHIPPING_SERVICE');
```
Các module export provider theo token; module dùng import module chủ (đã đăng ký sẵn trong `app.module.ts`).

**Quy ước truy cập bảng của người khác:**
| Ai | Được làm gì với bảng không phải của mình |
|---|---|
| TV1 (orders) | **Được UPDATE `Listing.status/reservedUntil/soldAt`** chỉ cho RESERVED ↔ ACTIVE → SOLD trong transaction checkout/thanh toán. Đọc `Offer` (ACCEPTED) để lấy giá, rồi set `USED`. |
| TV2 | Đọc `Order`/`OrderItem` (kiểm tra quyền đánh giá: đơn RELEASED/COMPLETED). Đọc `Event` (co-view cho gợi ý). |
| TV3 | **Đọc tất cả** (Dashboard, sitemap). Ghi `User.greenPoints` qua GreenPointService. Seed ghi tất cả bảng. |

---

## 8. Domain events (NestJS `@nestjs/event-emitter`) – `packages/shared/src/events.ts`

| Event | Phát bởi | Payload | Lắng nghe |
|---|---|---|---|
| `user.registered` | TV1 | `{ userId, email, referralCode? }` | TV3: tạo Referral, email chào mừng |
| `order.paid` | TV1 | `{ orderIds, paymentId, buyerId, sellerIds, amount, utmSource }` | TV2: thông báo người bán (socket) · TV3: email, ghi event `purchase` phía server |
| `order.shipped` / `order.delivered` | TV1 | `{ orderId, buyerId, sellerId }` | TV2: thông báo · TV3: email nhắc kiểm hàng |
| `order.completed` | TV1 | `{ orderId, buyerId, sellerId, subtotal }` | TV3: Điểm Xanh mua/bán, referral CONVERTED |
| `order.released` | TV1 | `{ orderId, sellerId, netAmount }` | TV2: thông báo |
| `order.cancelled` / `order.refunded` | TV1 | `{ orderId, buyerId, sellerId, reason, refundAmount }` | TV2, TV3 |
| `dispute.opened` / `dispute.resolved` | TV1 | `{ disputeId, orderId, buyerId, sellerId, result? }` | TV2: thông báo |
| `listing.approved` / `listing.rejected` | TV2 | `{ listingId, sellerId, reason? }` | TV2 (nội bộ), TV3 (sitemap revalidate) |
| `review.created` | TV2 | `{ reviewId, authorId, hasPhoto }` | TV3: +5 điểm nếu có ảnh |
| `cart.updated` | TV1 | `{ userId, listingIds }` | TV3: lên lịch email bỏ giỏ hàng |

---

## 9. Quy ước API

- Base URL: `/api/v1`. Next.js **rewrite** `/api/v1/:path*` → `http://localhost:4000/api/v1/:path*` (để cookie chạy cùng domain, dùng được `SameSite=Strict`).
- Response thành công: `{ "data": ..., "meta": { "page", "pageSize", "total" } }`. Lỗi: `{ "statusCode", "code": "LISTING_NOT_AVAILABLE", "message": "Sản phẩm đã có người mua" }`.
- Phân trang: `?page=1&pageSize=20`. Sắp xếp: `?sort=price_asc|price_desc|newest|popular|nearest`.
- Auth: cookie `access_token` (15 phút), `refresh_token` (7 ngày, path `/api/v1/auth`), CSRF: cookie `csrf_token` + header `X-CSRF-Token` cho POST/PUT/PATCH/DELETE (riêng webhook thanh toán bỏ qua CSRF).
- Decorator dùng chung (TV1): `@Public()`, `@Roles('ADMIN','MODERATOR')`, `@CurrentUser()`, `@Audit('ACTION')`.
- Socket.IO: `NEXT_PUBLIC_WS_URL`, namespace `/ws`, xác thực bằng token ngắn hạn từ `GET /api/v1/auth/socket-token` (TV1 cung cấp, TV2 dùng). Room `user:{id}`, `conv:{id}`.
- Cookie UTM (TV3 đặt, TV1 đọc khi checkout): `rl_utm` = JSON `{source,medium,campaign,ts}` (30 ngày, last-click). Cookie `rl_sid` (session id), `rl_ref` (mã giới thiệu).

## 10. Biến môi trường (`.env.example`)
```
DATABASE_URL=postgresql://reloop:reloop@localhost:5432/reloop
JWT_ACCESS_SECRET=  JWT_REFRESH_SECRET=  CSRF_SECRET=  RECEIPT_HMAC_SECRET=
VNP_TMN_CODE=  VNP_HASH_SECRET=  VNP_URL=https://sandbox.vnpayment.vn/paymentv2/vpcpay.html
VNP_RETURN_URL=http://localhost:3000/thanh-toan/ket-qua
PAYOS_CLIENT_ID=  PAYOS_API_KEY=  PAYOS_CHECKSUM_KEY=
CLOUDINARY_URL=
SMTP_HOST=localhost  SMTP_PORT=1025   # mailpit khi dev
GEMINI_API_KEY=      # tùy chọn (AI)
WEB_URL=http://localhost:3000  API_URL=http://localhost:4000
NEXT_PUBLIC_WS_URL=http://localhost:4000
```

## 11. Tài khoản dùng chung (seed fixtures N1 – TV1)
| Email | Mật khẩu | Vai trò |
|---|---|---|
| admin@reloop.vn | `Reloop@123` | ADMIN |
| mod@reloop.vn | `Reloop@123` | MODERATOR |
| seller1@reloop.vn, seller2@reloop.vn | `Reloop@123` | USER (đã eKYC) |
| buyer1@reloop.vn, buyer2@reloop.vn | `Reloop@123` | USER |

## 12. Định nghĩa "Xong" (Definition of Done) cho mọi task
- Chạy được trên local với dữ liệu seed, không lỗi TypeScript/ESLint.
- API có validate DTO (class-validator) + kiểm tra quyền (guard + quyền sở hữu tài nguyên).
- Giao diện responsive (360px và 1280px).
- Đã gọi `track()` ở các thao tác quan trọng của mình (theo danh sách event của TV3).
- Chụp màn hình lưu vào `docs/screenshots/<tv>/` để làm báo cáo.

## 13. Phân công báo cáo (8 chương, ≥ 40 trang)
| Chương | Phụ trách | Trang |
|---|---|---|
| 1. Giới thiệu đề tài | TV2 | 4 |
| 2. Tổng quan lý thuyết | TV2 | 6 |
| 3. Phân tích & Thiết kế (BR, state machine, ERD, kiến trúc, sequence) | TV1 | 10 |
| 4. Xây dựng & Tích hợp dịch vụ: 4.1 Thanh toán/Escrow/Bảo mật/PDF-QR | TV1 | 5 |
| 4.2 Giao diện, Bản đồ, Realtime, AI | TV2 | 4 |
| 5. Tiếp thị số & Traffic | TV3 | 5 |
| 6. Dashboard | TV3 | 5 |
| 7. Kiểm thử, Đánh giá & Demo (bảo mật: TV1; Lighthouse/hiệu năng/insight: TV3; chức năng UI: TV2) | Cả 3 | 4 |
| 8. Tài liệu tham khảo IEEE + gộp, định dạng, mục lục | TV3 | – |

