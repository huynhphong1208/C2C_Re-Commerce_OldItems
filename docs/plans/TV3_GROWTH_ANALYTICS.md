# TV3 – TĂNG TRƯỞNG & PHÂN TÍCH (Tracking, Marketing, SEO, Seed dữ liệu, Dashboard, Deploy, Báo cáo)
**Nhánh:** `tv3/growth-analytics` (nhánh con tùy chọn: `tv3/n1-tracking-voucher`, `tv3/n2-seed`, `tv3/n3-dashboard`, `tv3/n4-seo-marketing`, `release/v1.0`)
**Đọc trước:** [00_QUY_UOC_CHUNG.md](./00_QUY_UOC_CHUNG.md)

> [!IMPORTANT]
> Đề ghi rõ: *"không có dữ liệu giao dịch và log hành vi đủ để vẽ biểu đồ có ý nghĩa → Dashboard và đồ án không đạt"*. **Dữ liệu seed (N2) + Dashboard (N3) là phần bạn không được trễ.** Bạn cũng là **người gộp báo cáo, deploy và quay video** ở N5.

---

## 1. Phạm vi sở hữu

| Lớp | Thuộc về bạn |
|---|---|
| Prisma | `growth.prisma`; `prisma/seed/` (seed lớn – được ghi mọi bảng) |
| Backend modules | `tracking`, `vouchers`, `campaigns`, `referrals`, `green-points`, `mail`, `blog`, `analytics`, `seo` |
| Frontend routes | `/admin/dashboard/{tong-quan,escrow,an-toan}`, `/admin/marketing/{voucher,campaign,referral}`, `/blog`, `/blog/[slug]`, `/campaign/[slug]`, `/r/[code]`, `/tai-khoan/diem-xanh`, `app/sitemap.ts`, `app/robots.ts`, `middleware.ts` |
| Component/lib cung cấp | `lib/tracking.ts`, `lib/seo.ts`, `components/seo/JsonLd.tsx`, `components/marketing/{FlashSaleStrip, VoucherInput, Countdown}`, `components/charts/*` |
| Shared | `packages/shared/src/provinces.ts`; `apps/web/public/geo/vietnam.json` |
| DevOps | Deploy (Vercel + Render + Neon), baseline migration, Lighthouse, k6 |

## 2. Giao tiếp với người khác
| Bạn **cung cấp** | Cho ai | Hạn |
|---|---|---|
| `provinces.ts` + GeoJSON đã chốt | TV1, TV2 | **N1 12:00** |
| `track()` thật + `/track` API, cookie `rl_utm`, `rl_sid` | TV1, TV2 | N1 tối |
| `VOUCHER_SERVICE` thật (thay stub) + `VoucherInput` | TV1 | **N1 tối** |
| `GREEN_POINT_SERVICE` thật | TV2 | N1 tối |
| `FlashSaleStrip` | TV2 | N2 |
| Database đã seed 6 tháng (script `pnpm seed:big`) | TV1, TV2 | **N2 tối** |
| `lib/seo.ts`, `JsonLd` thật | TV2 | N4 trưa |

| Bạn **sử dụng** | Từ ai | Trong lúc chờ |
|---|---|---|
| Schema + business rules | TV1 (N1 10:30) | đọc file quy ước, viết logic generator offline |
| `catalog.ts` fixtures + `image-pool.json` | TV2 (N1 tối) | dùng danh mục tạm |
| Domain events `order.*`, `user.registered`, `cart.updated`, `review.created` | TV1, TV2 | viết listener trước, test bằng emit giả |
| Layout admin, component UI | TV2 (N1 15:00) | shadcn |

---

## 3. LỘ TRÌNH 5 NGÀY

### 🟧 NGÀY 1 – Event Tracking & UTM + Voucher/Flash Sale/Campaign
**Mục tiêu:** Mọi thao tác quan trọng được ghi vào bảng `Event` kèm UTM/thiết bị; voucher dùng thật trong checkout của TV1.

**08:00 – 10:30 (offline, chờ repo)**
- [ ] Chốt **danh sách tỉnh + GeoJSON**: tìm GeoJSON Việt Nam cấp tỉnh (ưu tiên 34 đơn vị sau sắp xếp 07/2025; nếu không có nguồn tin cậy → bộ 63 tỉnh). Chuẩn hóa thuộc tính `name` trong GeoJSON **trùng 100%** với `provinces.ts` (kèm `lat/lng` tâm tỉnh + `region: Bắc|Trung|Nam` + trọng số dân số để seed). Thông báo nhóm trước 12:00.
- [ ] Thiết kế **kịch bản sinh dữ liệu** (xem N2) trên giấy: phân phối, tỷ lệ, mùa vụ.
- [ ] Nhờ AI soạn sẵn **8–10 bài blog** "Sống xanh / Phối đồ secondhand / Cách kiểm tra đồ cũ / Escrow là gì" (≥ 800 từ, có H2/H3, chỉnh sửa lại theo giọng nhóm, ghi nguồn tham khảo) → lưu `prisma/seed/data/blog/*.md`.

**10:30 – 22:00**
- [ ] `middleware.ts` (Next): nếu URL có `utm_source` → set cookie `rl_utm` = `{source, medium, campaign, ts}` (30 ngày, last-click); chưa có `rl_sid` → tạo UUID (30 phút trượt); `?ref=` hoặc `/r/[code]` → cookie `rl_ref` (30 ngày). Không có UTM & có referrer ngoài → `source = referrer domain`, `medium = referral`; không có gì → `direct`.
- [ ] `lib/tracking.ts`:
  ```ts
  type Props = { listingId?: number; orderId?: number; value?: number; [k: string]: unknown };
  const queue: any[] = [];
  export function track(name: string, props: Props = {}) {
    if (typeof window === 'undefined') return;
    queue.push({ name, props, pageUrl: location.pathname + location.search, referrer: document.referrer, ts: Date.now() });
    if (queue.length >= 10) flush(); else scheduleFlush();   // gom lô 2s
  }
  function flush() {
    if (!queue.length) return;
    navigator.sendBeacon('/api/v1/track', new Blob([JSON.stringify(queue.splice(0))], { type: 'application/json' }));
  }
  addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flush());
  ```
  + `PageViewTracker` client component đặt trong layout gốc (nhờ TV2 thêm 1 dòng, hoặc bạn đưa vào `app/providers.tsx` của bạn) → `page_view` mỗi lần đổi route.
- [ ] `tracking` module: `POST /track` (`@Public @SkipCsrf`, throttle 60 req/phút/IP, tối đa 50 event/lô, whitelist tên event) → đọc `rl_sid`, `rl_utm`, user từ access token (nếu có), `deviceType` từ UA (`ua-parser-js`), `ipHash = sha256(ip + salt)` → `createMany`. Server-side: `@OnEvent('order.paid')` ghi event `purchase` (value = amount) – nguồn chính xác cho attribution.
- [ ] Danh sách event chuẩn (gửi nhóm): `page_view, product_view, search, filter_apply, add_to_cart, remove_from_cart, begin_checkout, add_payment_info, purchase, make_offer, chat_start, sign_up, login, campaign_view, referral_click, voucher_apply, blog_view`.
- [ ] `vouchers` module – implement `IVoucherService`:
  - `quote()`: kiểm `isActive`, thời gian, `usedCount < usageLimit`, số lần user đã dùng < `perUserLimit`, `subtotal ≥ minOrder`, scope SHOP thì `sellerId` khớp; tính discount: PERCENT (`min(subtotal*value/100, maxDiscount)`), FIXED, FREESHIP (`min(shippingFee, value)`); không vượt subtotal; trả `reason` tiếng Việt khi không hợp lệ.
  - `consume()`: trong tx của TV1 – `UPDATE "Voucher" SET "usedCount" = "usedCount"+1 WHERE id=? AND "usedCount" < "usageLimit"` (kiểm số dòng = 1, chống vượt lượt khi đồng thời) + tạo `VoucherUsage`.
  - `release(paymentId)`: xóa usage + giảm `usedCount`.
  - Đăng ký provider `{ provide: VOUCHER_SERVICE, useClass: VoucherService }` thay stub (báo TV1).
  - Admin CRUD `/admin/vouchers`, `GET /vouchers/available` (voucher đang chạy cho user).
- [ ] `campaigns` module: CRUD `/admin/campaigns` (+ **UTM Builder**: nhập source/medium/campaign → sinh link copy được), `GET /campaigns/:slug` (public), `GET /campaigns/active-flash-sale` (cho `FlashSaleStrip`).
- [ ] `green-points` module – implement `IGreenPointService.award()` (ghi `GreenPointTxn` + `User.greenPoints += points` trong tx), `POST /green-points/redeem` (500 điểm → tạo voucher cá nhân FIXED 20.000đ, `perUserLimit 1`, hạn 30 ngày).
- [ ] FE: `VoucherInput` (ô nhập + danh sách voucher khả dụng dạng thẻ, gọi `/checkout/quote` của TV1 qua prop callback), `Countdown`, `FlashSaleStrip` (banner đếm ngược + nút nhận voucher).

**✅ Kết quả N1:** vào `/?utm_source=facebook&utm_campaign=test` → cookie có UTM, bảng `Event` có `page_view` đúng nguồn; áp mã `XANH20` trong checkout của TV1 trừ tiền đúng. **PR 21:00.**

---

### 🟧 NGÀY 2 – Sinh dữ liệu mô phỏng 6 tháng + Thống kê mô tả
**Mục tiêu:** DB có dữ liệu đủ lớn, logic, có xu hướng – mọi người chạy `pnpm seed:big` là có.

- [ ] Cấu trúc `prisma/seed/`: `index.ts` (fixtures nhỏ của cả nhóm), `big/` (generator của bạn): `config.ts`, `users.ts`, `listings.ts`, `orders.ts`, `events.ts`, `security.ts`, `marketing.ts`, `blog.ts`, `stats.ts`. Lệnh: `pnpm seed:big` (xóa sạch + sinh lại, có `--seed=42` để tái lập kết quả – dùng `faker.seed(42)`).
- [ ] Thư viện: `@faker-js/faker` (`fakerVI`), `date-fns`. Ghi theo lô `createMany` 1.000 dòng/lô.
- [ ] **Kịch bản & số lượng** (khung thời gian **01/07/2026 → 28/12/2026**):

| Đối tượng | Số lượng | Quy tắc logic |
|---|---|---|
| Users | 300 (60 seller tích cực, 25% eKYC) | `createdAt` rải đều + tăng theo chiến dịch; tỉnh theo trọng số dân (HCM 30%, HN 22%, ĐN 6%…); mật khẩu chung `Reloop@123` (hash 1 lần dùng lại) |
| Listings | 500 | ảnh từ `image-pool.json` của TV2 theo danh mục; giá theo khung danh mục × hệ số tình trạng; 55% SOLD, 35% ACTIVE, 10% khác |
| Payments | ~1.300 | 8% FAILED (lý do: hủy, hết hạn, sai chữ ký giả lập 0.5%) |
| Orders | ~1.100 | **mùa vụ**: hệ số theo tháng (T7 0.7 → T12 1.4), đỉnh 9/9, 10/10, 11/11, Black Friday 27/11, 12/12 (×2.5–4); giờ cao điểm 20–23h; 1 payment có 1–3 order |
| Trạng thái đơn | RELEASED 70%, CANCELLED 8%, CANCELLED_REFUNDED 3%, REFUNDED 3%, PARTIAL_REFUND 1.5%, DISPUTED 1%, đang xử lý (PAID_HELD/SHIPPED/DELIVERED) gần ngày hiện tại 13.5% | timestamps tuần tự: paid → shipped (+2–40h) → delivered (+1–4 ngày) → completed (≤72h) → released |
| Escrow + Ledger | mỗi đơn đã thanh toán | **tính tiền bằng đúng công thức `BR` của TV1** (phí bảo vệ, hoa hồng 8%/5%, ship Haversine); mỗi `txnGroup` cân bằng |
| Disputes | ~60 | lý do theo tỷ lệ; 2–3 seller "xấu" có tỷ lệ khiếu nại cao (để scatter phát hiện) |
| Reviews | ~650 | 80% đơn RELEASED; rating lệch theo seller tốt/xấu |
| Events | **70.000–100.000** | sinh theo phiên: mỗi phiên chọn nguồn UTM → chuỗi `page_view → product_view → add_to_cart → begin_checkout → purchase` với xác suất rơi theo nguồn; `purchase` khớp `orderId` thật |
| Nguồn traffic | facebook 30%, tiktok 25%, google 20%, direct 12%, email 6%, referral 7% | CR khác nhau (email & referral cao, tiktok traffic lớn CR thấp) → insight rõ |
| Login logs | ~6.000 | 3% bất thường: 3 IP brute-force (50–200 lần sai trong 10 phút), đăng nhập 2–4h sáng từ IP lạ |
| Referral clicks | ~1.500 | 2 referrer "click ảo" (nhiều click/1 IP, CR = 0) |
| Vouchers/Campaigns | 15 / 6 | gắn với các đợt sale; VoucherUsage khớp đơn |
| Green point txns, Notifications, Blog | tương ứng | |

- [ ] Sinh `orders` **dựa trên listings đã SOLD** (mỗi listing SOLD đúng 1 order RELEASED/COMPLETED…), giá snapshot = giá listing (hoặc giá offer 20% trường hợp).
- [ ] `stats.ts` → xuất `docs/data/thong-ke-mo-ta.md` + CSV: số bản ghi từng bảng, khoảng thời gian, phân bố theo danh mục/trạng thái/tỉnh/nguồn (dùng ngay cho báo cáo mục "Mô tả dữ liệu").
- [ ] Kiểm tra toàn vẹn sau seed: SQL Σdebit = Σcredit theo `txnGroup`; không listing SOLD thiếu order; event `purchase` ≤ số order.

**Khung sinh phiên event (gợi ý)**
```ts
const FUNNEL: Record<string, number[]> = {        // xác suất đi tiếp: pv→product, product→cart, cart→checkout, checkout→purchase
  facebook: [0.55, 0.12, 0.55, 0.62], tiktok: [0.60, 0.08, 0.50, 0.55], google: [0.70, 0.15, 0.60, 0.70],
  email: [0.75, 0.22, 0.65, 0.78], referral: [0.72, 0.20, 0.62, 0.75], direct: [0.65, 0.14, 0.58, 0.70],
};
```

**✅ Kết quả N2:** `pnpm seed:big` chạy < 3 phút, tạo đủ số lượng; file thống kê mô tả; thông báo nhóm pull & seed. **PR 21:00.**

---

### 🟧 NGÀY 3 – Dashboard tương tác Apache ECharts (3 trang)
**Mục tiêu:** ≥ 12 biểu đồ đúng ngữ nghĩa, bộ lọc động, **cross-filter**, **drill-down**, tooltip đa chiều, khu vực giám sát an toàn.

- [ ] `analytics` module (`@Roles('ADMIN')`), mọi endpoint nhận filter chung `?from&to&categoryId&utmSource&province&condition`, dùng `$queryRaw` có tham số (`Prisma.sql`), cache in-memory 60s:
  | Endpoint | Truy vấn chính |
  |---|---|
  | `/admin/analytics/kpis` | GMV (Σ subtotal đơn đã thanh toán), doanh thu sàn (commission + protectionFee), **tiền đang giữ Escrow**, số đơn, AOV, CO₂ tiết kiệm, so sánh kỳ trước |
  | `/revenue-series?granularity=day|week|month` | `date_trunc` GMV, doanh thu, số đơn |
  | `/geo` | đơn & GMV theo `Order.province` |
  | `/category-tree` | GMV theo danh mục cha → con (treemap/sunburst) |
  | `/funnel` | đếm session distinct theo từng bước từ `Event` |
  | `/utm` | sessions, orders, revenue, CR theo `utmSource` (+ campaign) |
  | `/escrow-flow` | đếm chuyển trạng thái từ `OrderStatusHistory` (Sankey) |
  | `/escrow-balance` | số dư HELD/RELEASED/REFUNDED theo ngày (ledger) |
  | `/sla` | phân bố giờ PAID→SHIPPED, PAID→RELEASED (boxplot) |
  | `/seller-risk` | mỗi seller: số đơn, tỷ lệ khiếu nại, GMV |
  | `/security/payments` | tỷ lệ payment FAILED theo ngày, lỗi chữ ký |
  | `/security/logins` | heatmap đăng nhập thất bại giờ × thứ, top IP nghi vấn |
  | `/security/cancellations` | tỷ lệ hủy theo ngày + ngưỡng mean+2σ |
  | `/security/referral-fraud` | referrer có click/IP cao, CR thấp |
  | `/drill/orders?…` | danh sách đơn theo filter (phân trang) → link trang chi tiết đơn |
- [ ] FE (`echarts` + `echarts-for-react`, import động `ssr:false`):
  - **Store lọc chung** (`zustand`): `{from, to, categoryId, utmSource, province, condition}`; thanh filter trên cùng (DateRangePicker có preset 7/30/90 ngày/6 tháng, select danh mục, select kênh, chip bộ lọc đang áp, nút Reset); đồng bộ lên URL query.
  - **Cross-filter:** `onEvents={{ click: (p) => setFilter({ province: p.name }) }}` trên Geo-map; click cột UTM → `utmSource`; click ô treemap → `categoryId` → mọi biểu đồ khác refetch (SWR key theo filter).
  - **Drill-down:** treemap danh mục cha → con → bảng sản phẩm; click điểm scatter seller → drawer danh sách đơn của seller → link đơn; click KPI "Số đơn" → bảng đơn.
  - Đăng ký bản đồ: `echarts.registerMap('vietnam', geojson)` + `visualMap` liên tục.
  - **Trang `tong-quan`:** 6 KPI card (sparkline), Time-series (line+bar, `dataZoom`), Choropleth VN, Treemap/Sunburst danh mục, Funnel, Bar stacked UTM (sessions/orders/revenue + đường CR trục phụ).
  - **Trang `escrow`:** Sankey luồng trạng thái, Stacked area số dư escrow, Boxplot SLA, Scatter bubble seller rủi ro (ngưỡng màu đỏ).
  - **Trang `an-toan`:** Gauge tỷ lệ lỗi thanh toán + line theo ngày (markLine ngưỡng 5%), Heatmap đăng nhập thất bại, Line tỷ lệ hủy với vùng bất thường (markArea), bảng IP nghi vấn & referral click ảo (badge cảnh báo).
  - Tooltip đa chiều (formatter: giá trị, % so kỳ trước, số đơn, AOV); nút Export CSV mỗi biểu đồ; responsive (1 cột mobile).

**Ví dụ cross-filter Geo-map**
```tsx
<ReactECharts option={geoOption(data)} style={{ height: 420 }}
  onEvents={{ click: (p: any) => setFilter({ province: p.name === filter.province ? undefined : p.name }) }} />
```

**✅ Kết quả N3:** 3 trang dashboard chạy trên dữ liệu seed, click tỉnh/kênh/danh mục lọc toàn trang, drill-down tới đơn. **PR 21:00.**

---

### 🟧 NGÀY 4 – SEO kỹ thuật, Blog, Landing UTM, Referral, Email tự động, Điểm Xanh
**Mục tiêu:** Hoàn thiện yêu cầu "Tiếp thị số & Traffic" (≥ 2 công cụ – ta làm 5).

- [ ] **`lib/seo.ts`** (giao TV2 trước 12:00):
  - `buildMetadata({title, description, path, image})` → `title` (≤ 60 ký tự, template `%s | ReLoop`), `description` (≤ 160), `alternates.canonical`, `openGraph` (type, url, images 1200×630, locale `vi_VN`), `twitter: summary_large_image`.
  - `productJsonLd(listing)` → `Product` + `Offer` (`priceCurrency: VND`, `availability`, `itemCondition: https://schema.org/UsedCondition` hoặc `NewCondition` cho NEW_TAG) + `AggregateRating` (nếu có review) + `brand`; `breadcrumbJsonLd(items)`; `organizationJsonLd()`; `articleJsonLd(post)`.
  - `components/seo/JsonLd.tsx`: `<script type="application/ld+json">` (escape `<` thành `\u003c`).
- [ ] `app/robots.ts` (disallow `/admin`, `/thanh-toan`, `/gio-hang`, `/tai-khoan`, `/kenh-nguoi-ban`, `/api`; trỏ sitemap), `app/sitemap.ts` (trang tĩnh, danh mục, listing ACTIVE, shop, blog, campaign – lấy từ `GET /seo/sitemap-data`).
- [ ] `blog` module + FE `/blog` (lưới bài, lọc tag), `/blog/[slug]` (SSG + `generateStaticParams`, mục lục, CTA tới danh mục liên quan, chia sẻ Facebook/Zalo, OG riêng, `track('blog_view')`).
- [ ] **Landing `/campaign/[slug]`**: hero, đếm ngược, voucher nhận nhanh (đăng nhập → lưu), lưới sản phẩm theo chủ đề, khối "Escrow bảo vệ bạn"; `track('campaign_view')`. Tạo sẵn 2 campaign: `thu-6-xanh` (FLASH_SALE) & `tet-secondhand` (LANDING) + link UTM cho Facebook/TikTok/Email.
- [ ] **Referral**: `GET /r/[code]` (route handler Next) → gọi `POST /referrals/click` (ghi `ReferralClick`: ipHash, UA, fingerprint đơn giản; bỏ qua nếu cùng IP > 5 lần/giờ) → set `rl_ref` → redirect trang chủ kèm `utm_source=referral&utm_campaign=<code>`. `@OnEvent('user.registered')` → tạo `Referral(REGISTERED)` (chặn tự giới thiệu, cùng ipHash với người giới thiệu → `REJECTED`). `@OnEvent('order.completed')` đơn đầu tiên của referee → `CONVERTED` → +50 điểm cả hai. Trang `/admin/marketing/referral` (bảng top referrer: click, đăng ký, chuyển đổi, cờ nghi vấn).
- [ ] **Email tự động** (`mail` module, `nodemailer` → Mailpit khi dev, Gmail SMTP/Resend khi deploy; template HTML bằng `mjml` hoặc chuỗi template):
  - `user.registered` → chào mừng + mã giới thiệu.
  - `order.paid` → "Tiền của bạn đang được ReLoop giữ an toàn" (người mua) / "Bạn có đơn mới, gửi hàng trước …" (người bán).
  - `order.delivered` → nhắc kiểm hàng trong 72h; cron nhắc trước hạn 24h.
  - **Bỏ giỏ hàng**: `cart.updated` → cron mỗi 15 phút tìm giỏ có item ACTIVE, không có order trong 2h, chưa gửi mail → gửi email kèm voucher `QUAYLAI10`; ghi `EmailLog` + gắn UTM `utm_source=email&utm_campaign=abandoned_cart` vào link.
- [ ] **Điểm Xanh**: listener `order.completed` (+1 điểm/10.000đ cho buyer, +20 cho seller), `review.created` (+5 nếu có ảnh); trang `/tai-khoan/diem-xanh` (tổng điểm, CO₂ cá nhân đã tiết kiệm, lịch sử, đổi voucher, link giới thiệu + nút copy/chia sẻ, bảng xếp hạng "Chiến binh xanh" top 10).
- [ ] Trang admin `/admin/marketing/voucher`, `/admin/marketing/campaign` (CRUD + UTM builder + thống kê lượt dùng).

**✅ Kết quả N4:** `view-source` PDP có meta/OG/JSON-LD hợp lệ (kiểm bằng Rich Results Test/validator.schema.org); `/sitemap.xml`, `/robots.txt` OK; luồng referral & email bỏ giỏ chạy (xem trong Mailpit). **PR 21:00.**

---

### 🟧 NGÀY 5 – Deploy, Đo lường, Gộp báo cáo, Video demo
**Buổi sáng – Release & Deploy**
- [ ] 09:00 chốt code: cả nhóm merge vào `develop` → bạn tạo `release/v1.0`, chỉ nhận bugfix.
- [ ] `prisma migrate dev --name init` (baseline) trên DB sạch → commit `prisma/migrations`.
- [ ] Neon/Supabase (Postgres) → `prisma migrate deploy` → `pnpm seed:big`.
- [ ] API lên **Render** (Web Service, Node; build `pnpm --filter api build`; health check `/api/v1/health`); cấu hình env (VNPay IPN URL = domain Render), Socket.IO cùng service.
- [ ] Web lên **Vercel** (root `apps/web`; rewrite `/api/v1` → Render URL; `NEXT_PUBLIC_WS_URL`).
- [ ] Kiểm thử end-to-end trên bản deploy (dự phòng: demo localhost).

**Buổi chiều – Đo lường & đánh giá**
- [ ] **Lighthouse** (Chrome DevTools, chế độ Mobile + Desktop) cho Trang chủ, Danh mục, PDP, Blog → chụp màn hình, ghi bảng; cùng TV2 sửa nhanh các điểm < 90 (SEO/Best Practices/Accessibility).
- [ ] **k6** load test: `GET /listings` và `GET /listings/:slug` 50–100 VU trong 1 phút → p95, error rate; đo độ trễ Socket (gửi–nhận) → bảng đánh giá độ trễ.
- [ ] Chạy kịch bản demo đầu–cuối 2 lần, ghi các con số **insight kinh doanh** từ dashboard (kênh có CR cao nhất, danh mục GMV cao nhất, tỉnh dẫn đầu, tỷ lệ tranh chấp, thời gian giải ngân TB, seller rủi ro) cho Chương 6–7.
- [ ] Lighthouse/GA4 (tùy chọn): gắn GA4 song song để đối chiếu với tracking tự xây.

**Tối – Báo cáo & Video**
- [ ] Viết Chương 5 (SEO kỹ thuật + ảnh Lighthouse, UTM & landing, voucher/flash sale, referral, email, điểm xanh, kiến trúc tracking & attribution), Chương 6 (thiết kế dashboard, từng biểu đồ + ý nghĩa, cross-filter/drill-down, khu vực an toàn, insight), Chương 7 (Lighthouse, k6, độ trễ, + gộp test của TV1/TV2), Chương 8 (IEEE – dùng Zotero/Mendeley style IEEE).
- [ ] **Gộp báo cáo** (nhận phần TV1/TV2 trước 17:00): mục lục tự động, đánh số hình/bảng, kiểm tra ≥ 40 trang, thống nhất font (Times New Roman 13, giãn dòng 1.3), kiểm đạo văn (trích dẫn đầy đủ).
- [ ] **Video demo HD** (OBS, 1080p, 8–12 phút, có phụ đề/thuyết minh) theo kịch bản:
  1. Mở link `…/campaign/thu-6-xanh?utm_source=tiktok&utm_medium=video&utm_campaign=friday_green` (TV3)
  2. Tìm kiếm/lọc → Gần tôi → PDP → chat & trả giá (TV2)
  3. Giỏ hàng → voucher → VNPay sandbox → PDF biên nhận → QR verify (TV1)
  4. Người bán gửi hàng → giao → xác nhận → giải ngân; 1 đơn khiếu nại → admin phân xử (TV1)
  5. Admin Dashboard: đơn mới xuất hiện, lọc kênh TikTok, click tỉnh, drill-down tới đơn vừa tạo; trang an toàn (TV3)
- [ ] 22:00: merge `release/v1.0` → `main`, tag `v1.0`.

---

## 4. Checklist bàn giao cuối cùng
- [ ] `pnpm seed:big` tái lập được, ledger seed cân bằng, thống kê mô tả có trong báo cáo.
- [ ] Dashboard: ≥ 12 biểu đồ, bộ lọc ngày/danh mục/kênh/tỉnh, cross-filter, drill-down, tooltip đa chiều, trang an toàn vận hành.
- [ ] Trả lời được bằng số: **"Nguồn traffic nào tạo ra nhiều đơn/doanh thu nhất?"**
- [ ] SEO: meta, OG, robots, sitemap, JSON-LD Product/Review/Breadcrumb, URL thân thiện, ảnh Lighthouse.
- [ ] ≥ 2 công cụ marketing chạy thật (ta có: Landing UTM, Voucher/Flash sale, Referral, Email bỏ giỏ, Điểm Xanh).
- [ ] Bản deploy + video dự phòng + báo cáo PDF ≥ 40 trang.

