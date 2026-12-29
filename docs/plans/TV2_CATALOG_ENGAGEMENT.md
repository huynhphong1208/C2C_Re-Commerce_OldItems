# TV2 – DANH MỤC & TƯƠNG TÁC (Storefront, Bản đồ, Realtime, AI)
**Nhánh:** `tv2/catalog-engagement` (nhánh con tùy chọn: `tv2/n1-design-listing`, `tv2/n2-search-pdp`, `tv2/n3-maps-reviews`, `tv2/n4-realtime-ai`)
**Đọc trước:** [00_QUY_UOC_CHUNG.md](./00_QUY_UOC_CHUNG.md)

> [!IMPORTANT]
> Bạn quyết định **"bộ mặt" của web** (design system, layout dùng chung) – hai bạn còn lại dùng lại component của bạn. Ưu tiên giao **layout + bộ component shadcn + ListingCard** trước **15:00 N1**.

---

## 1. Phạm vi sở hữu

| Lớp | Thuộc về bạn |
|---|---|
| Prisma | `catalog.prisma` |
| Backend modules | `catalog` (category, brand), `listings`, `uploads`, `moderation`, `geo`, `recycle`, `offers`, `chat`, `notifications` (Socket.IO gateway), `reviews`, `recommend` (gợi ý + định giá) |
| Frontend routes | `/`, `/danh-muc/[slug]`, `/tim-kiem`, `/san-pham/[slug]`, `/shop/[username]`, `/gan-toi`, `/diem-tai-che`, `/kenh-nguoi-ban/tin-dang`, `/kenh-nguoi-ban/dang-tin`, `/tai-khoan/tin-nhan`, `/tai-khoan/thong-bao`, `/admin/duyet-tin`, `/admin/danh-muc` + **tất cả `layout.tsx`** |
| Component cung cấp | `components/ui/*` (shadcn), `components/layout/*` (Header, Footer, MobileBottomNav, AdminSidebar, SellerSidebar, AccountSidebar), `ListingCard`, `ConditionBadge`, `PriceTag`, `ImageUploader`, `components/map/MapPicker`, `lib/socket.ts`, `NotificationBell`, `ChatDrawer` |
| Tailwind | `tailwind.config.ts`, `app/globals.css` (design tokens) |

## 2. Giao tiếp với người khác
| Bạn **cung cấp** | Cho ai | Hạn |
|---|---|---|
| Layout + menu đầy đủ link của cả 3 người, shadcn components, ListingCard | TV1, TV3 | **N1 15:00** |
| API `GET /listings`, `/categories`, `/brands` (cho seed & dashboard) | TV3 | N1 tối |
| `POST /uploads` (ảnh, trả URL) | TV1 (bằng chứng khiếu nại) | N1 tối |
| `MapPicker` | TV1 (checkout, địa chỉ) | **N3 trưa** |
| Danh mục chuẩn + hệ số CO₂/nước (`prisma/seed/fixtures/catalog.ts`) | TV3 (seed) | **N1 tối** |
| Lắng nghe `order.*`, `dispute.*` → thông báo realtime | TV1 | N4 |
| Phát `listing.approved/rejected`, `review.created` | TV3 | N2–N3 |

| Bạn **sử dụng** | Từ ai | Trong lúc chờ |
|---|---|---|
| Guards/`@CurrentUser`, `lib/api.ts`, `useAuth`, `/auth/socket-token` | TV1 (N1 tối) | đăng nhập bằng fixtures, gọi API bằng token dev |
| `SHIPPING_SERVICE.quote` (ước tính phí ship ở PDP) | TV1 (N2) | ẩn ô ước tính |
| `EscrowBadge` | TV1 (N2) | placeholder |
| `lib/seo.ts` + `JsonLd` | TV3 (N4) | stub – bạn **vẫn gọi** `buildMetadata()` trong `generateMetadata` |
| `track()`, `FlashSaleStrip` | TV3 | stub |
| `GREEN_POINT_SERVICE.award` (check-in điểm tái chế) | TV3 | stub |

---

## 3. LỘ TRÌNH 5 NGÀY

### 🟩 NGÀY 1 – Design System, Layout dùng chung, API Danh mục & Tin đăng
**Mục tiêu:** Có giao diện khung cho cả nhóm; CRUD tin đăng + upload ảnh chạy được.

**08:00 – 10:30 (chờ TV1 dựng repo – làm offline)**
- [ ] Chốt **design tokens** (theo kế hoạch tổng Mục 11.1): Primary `#2F6B4F`, nền kem `#F7F3EA`, CTA `#E07A3F`, text `#1F2933`, lỗi `#D64545`, escrow `#2B6CB0`; font **Be Vietnam Pro** (`next/font/google`); radius 12px; shadow nhẹ.
- [ ] Phác wireframe nhanh (giấy/Figma/Excalidraw) 5 màn: Trang chủ, Danh sách, PDP, Đăng tin, Seller Center.
- [ ] Chuẩn bị **danh mục**: 8 cha (Áo, Quần, Váy & Đầm, Áo khoác, Giày, Túi xách, Phụ kiện, Đồ Upcycle) / ~30 con, kèm `co2PerItemKg`, `waterPerItemL` (tra nguồn, ví dụ báo cáo WRAP/Ellen MacArthur, ghi link trích dẫn); 40 thương hiệu.
- [ ] Gom 150–300 ảnh sản phẩm (Kaggle *Fashion Product Images (Small)* / Unsplash) → upload Cloudinary theo thư mục danh mục → xuất `image-pool.json` **gửi TV3** cho seed.

**10:30 – 15:00 – Giao diện dùng chung (ưu tiên giao sớm)**
- [ ] `tailwind.config.ts` + `globals.css` biến màu; `npx shadcn@latest init` rồi **cài một lần toàn bộ**: `button input textarea select checkbox radio-group switch slider label form card badge dialog sheet drawer dropdown-menu popover tooltip tabs table pagination skeleton toast(sonner) avatar separator scroll-area command calendar date-picker(react-day-picker) accordion breadcrumb carousel progress alert`.
- [ ] `components/layout`: `Header` (logo, ô tìm kiếm có gợi ý, icon tin nhắn/thông báo/giỏ, nút **Đăng bán**, menu tài khoản), `Footer` (link Chính sách Escrow, Đổi trả, Blog, Liên hệ), `MobileBottomNav` (Trang chủ, Tìm, **+ Đăng bán**, Tin nhắn, Tôi), `AdminSidebar`, `SellerSidebar`, `AccountSidebar` – **điền sẵn link của TV1, TV3 theo bảng Mục 3.1**.
- [ ] Các `layout.tsx`: gốc, `(storefront)`, `admin` (kiểm role phía client qua `useAuth`, server qua cookie), `kenh-nguoi-ban`, `tai-khoan`.
- [ ] `ListingCard` (ảnh 4:5, giá, giá gốc gạch, % tiết kiệm, `ConditionBadge`, size, khu vực, ❤), `ConditionBadge` (màu theo grade), `PriceTag` (format `Intl.NumberFormat('vi-VN')`). **PR giữa ngày 13:30–15:00 vào develop** để TV1/TV3 dùng.

**15:00 – 22:00 – Backend danh mục & tin đăng**
- [ ] `catalog`: `GET /categories` (cây), `GET /brands`; Admin CRUD `/admin/categories`.
- [ ] `uploads`: `POST /uploads` (multer, chỉ `image/jpeg|png|webp`, ≤ 5MB, video `mp4` ≤ 20MB cho bằng chứng) → Cloudinary → trả `{url}`.
- [ ] `listings`:
  - `POST /listings` (yêu cầu `phoneVerified`; người chưa eKYC ≤ 5 tin ACTIVE – BR-03), DTO validate BR-10/11/14 (≥3 ảnh, FAIR bắt buộc `defectNote` + ảnh lỗi, giá 10k–50tr, `price ≤ originalPrice` khi không phải NEW_TAG); sinh `slug` = slugify(title) + `-` + id; `searchText` = bỏ dấu(title + brand + category + color + material); `co2SavedKg` từ category; **lọc từ khóa cấm** (`fake, rep 1:1, super fake, hàng nhái…`) → `REJECTED` tự động; mặc định `PENDING_REVIEW`.
  - `PATCH /listings/:id` (chỉ chủ; không sửa giá khi `RESERVED` – BR-16; sửa ảnh/tình trạng → quay lại `PENDING_REVIEW`), `DELETE` (→ `HIDDEN`), `GET /listings/mine?status=`.
- [ ] Fixtures: `prisma/seed/fixtures/catalog.ts` (danh mục, brand, 20 tin mẫu ACTIVE) → **gửi TV3**.
- [ ] Trang chủ khung (hero, dải "Escrow 3 bước", danh mục icon, lưới "Mới đăng").

**✅ Kết quả N1:** layout dùng chung đã merge; tạo tin đăng qua API (Postman) có ảnh Cloudinary; trang chủ hiển thị tin. **PR 21:00.**
**Gợi ý prompt AI:** *"Tạo Header/Footer/MobileBottomNav responsive bằng Next.js 14 App Router + Tailwind + shadcn với design tokens sau: … menu gồm …"*

---

### 🟩 NGÀY 2 – Tìm kiếm & Lọc đa tiêu chí, PDP, Shop, Đăng tin, Duyệt tin
**Mục tiêu:** Người dùng tìm → lọc → xem chi tiết; người bán đăng tin qua wizard; moderator duyệt.

- [ ] `GET /listings` (public) – lọc: `q` (bỏ dấu, `ILIKE` trên `searchText`; bật `pg_trgm` + GIN index để nhanh), `category` (bao gồm danh mục con), `brand[]`, `size[]`, `condition[]`, `color[]`, `minPrice/maxPrice`, `province`, `verifiedSeller`, `lat/lng/radius` (để N3), `sort` = newest|price_asc|price_desc|popular(viewCount)|nearest; chỉ `ACTIVE`; trả `meta` phân trang + **facets** (đếm theo condition/size/brand để hiện số bên cạnh bộ lọc).
- [ ] `GET /listings/:slug` (tăng `viewCount` – chống spam: 1 lần/session/30 phút bằng cache Map/LRU), kèm seller (username, avatar, reputation, số đơn hoàn tất, tỷ lệ giao đúng hạn – đọc `Order`), ảnh, SP cùng shop.
- [ ] `GET /shops/:username` (thông tin + tin ACTIVE + đánh giá).
- [ ] `moderation`: `GET /admin/listings?status=PENDING_REVIEW`, `PATCH /admin/listings/:id/approve|reject {reason}` (`@Roles('MODERATOR','ADMIN')`) → emit `listing.approved/rejected`.
- [ ] FE:
  - `/tim-kiem` & `/danh-muc/[slug]`: **Server Component** đọc `searchParams` (URL là nguồn sự thật → chia sẻ được, SEO được); sidebar lọc (checkbox brand có ô tìm, chip size, slider giá, select tỉnh, toggle "Người bán đã xác thực"); chip bộ lọc đang áp + "Xóa tất cả"; sort; phân trang; mobile: nút "Lọc" mở `Sheet` từ dưới; skeleton loading; `track('search')`, `track('filter_apply')`.
  - `/san-pham/[slug]`: gallery (carousel + zoom + thumbnail, ảnh lỗi gắn nhãn "Lỗi"), tiêu đề, giá, % tiết kiệm, `ConditionBadge` + tooltip giải thích, size + **bảng số đo**, mô tả, khối **CO₂ & nước tiết kiệm**, `EscrowBadge`, thẻ người bán, nút **Mua ngay / Thêm vào giỏ** (gọi `POST /cart` của TV1) / **Trả giá** / **Chat** (N4), SP tương tự (N4), breadcrumb; `generateMetadata` gọi `buildMetadata()` + chèn `<JsonLd data={productJsonLd(listing)} />` (stub TV3); `track('product_view')`.
  - `/shop/[username]`: banner, avatar, điểm uy tín, huy hiệu "Người bán tin cậy", tabs Đang bán / Đánh giá.
  - `/kenh-nguoi-ban/dang-tin`: **wizard 4 bước** (Ảnh kéo-thả sắp xếp, ≥3 → Thông tin → Giá [ô gợi ý AI để N4, hiển thị "phí sàn 8% → bạn thực nhận X"] → Giao hàng: cân nặng + địa chỉ lấy hàng [MapPicker N3]); lưu nháp `DRAFT`.
  - `/kenh-nguoi-ban/tin-dang`: tabs theo trạng thái, lý do bị từ chối, sửa/ẩn.
  - `/admin/duyet-tin`: hàng đợi dạng bảng + xem nhanh (dialog ảnh lớn), nút Duyệt / Từ chối (chọn lý do mẫu).

**✅ Kết quả N2:** tìm "jean", lọc size M + LIKE_NEW + giá 100k–300k ra đúng; PDP đẹp trên mobile; đăng tin → duyệt → hiện trên trang chủ. **PR 21:00.**

---

### 🟩 NGÀY 3 – Bản đồ & Định vị + Đánh giá & Uy tín
**Mục tiêu:** Dịch vụ bản đồ (yêu cầu bắt buộc của đề) + hệ thống đánh giá.

- [ ] Cài `leaflet`, `react-leaflet`, `leaflet.markercluster`; import động `dynamic(() => import(...), { ssr: false })`.
- [ ] `geo` module (proxy tới Nominatim để kèm `User-Agent` + cache, tuân thủ giới hạn 1 req/s):
  - `GET /geo/search?q=` (geocoding địa chỉ → lat/lng), `GET /geo/reverse?lat&lng` (→ địa chỉ + tỉnh, chuẩn hóa tên tỉnh theo `packages/shared/provinces.ts` của TV3).
- [ ] **`MapPicker`** (giao TV1 trước 12:00): ô tìm địa chỉ (debounce 500ms) + bản đồ kéo ghim + nút "Vị trí của tôi" (`navigator.geolocation`) → `onChange({lat, lng, address, province})`.
- [ ] **Gần tôi** – `GET /listings?lat&lng&radius=5` (km) dùng bounding-box lọc nhanh + Haversine SQL:
  ```sql
  SELECT id, ( 6371 * acos( cos(radians(${lat})) * cos(radians(lat)) * cos(radians(lng) - radians(${lng}))
         + sin(radians(${lat})) * sin(radians(lat)) ) ) AS distance_km
  FROM "Listing"
  WHERE status = 'ACTIVE' AND lat BETWEEN ${lat - d} AND ${lat + d} AND lng BETWEEN ${lng - d} AND ${lng + d}
  ORDER BY distance_km LIMIT 100;   -- d ≈ radius / 111
  ```
  FE `/gan-toi`: bản đồ + cluster marker (popup mini ListingCard) + danh sách bên cạnh (mobile: tab Bản đồ/Danh sách), slider bán kính 1–20km. Ở PDP: "Cách bạn ~X km" và ước tính phí ship (gọi `SHIPPING_SERVICE` qua `GET /shipping/estimate?listingId&lat&lng` – nhờ TV1 mở endpoint hoặc bạn tự gọi service qua token DI).
- [ ] **Điểm tái chế** – `recycle` module: seed 25–40 điểm (HCM, HN, ĐN: H&M Garment Collecting, điểm thu gom quần áo, chùa/từ thiện – ghi nguồn), `GET /recycle-points?lat&lng`, `POST /recycle-points/:id/checkin {qrSecret, lat, lng}` → kiểm tra khoảng cách ≤ 200m, 1 lần/ngày/điểm → `greenPointService.award(userId,'RECYCLE_CHECKIN',30,'RecyclePoint',id)`. FE `/diem-tai-che`: bản đồ + danh sách + nút "Chỉ đường" (link Google Maps `https://www.google.com/maps/dir/?api=1&destination=lat,lng`) + nút "Check-in" (quét QR bằng `html5-qrcode`).
- [ ] `reviews` module: `POST /reviews {orderId, rating, comment, images[]}` – chỉ khi đơn `COMPLETED/RELEASED`, trong 14 ngày, mỗi chiều 1 lần (BR-60); emit `review.created`. `GET /users/:id/reviews`. Cập nhật `reputationScore` (BR-61):
  `score = 0.6*avgRating + 0.2*(5*onTimeRate) + 0.2*(5*(1 - disputeLostRate))` (tính khi có review mới + cron hằng đêm).
- [ ] FE: form đánh giá (nhúng vào trang chi tiết đơn của TV1 qua component `ReviewForm` – **bạn viết component, TV1 chỉ đặt vào**), hiển thị đánh giá ở PDP/shop, huy hiệu "Người bán tin cậy" (score ≥ 4.5 & ≥ 10 đơn).

**✅ Kết quả N3:** chọn địa chỉ trên bản đồ, xem đồ gần tôi theo bán kính, check-in điểm tái chế được cộng điểm (stub/thật), đánh giá cập nhật uy tín. **PR 21:00.**

---

### 🟩 NGÀY 4 – Realtime (Chat, Make an Offer, Thông báo) + AI (Gợi ý & Định giá)
**Mục tiêu:** Dịch vụ thời gian thực + dịch vụ thông minh (đề yêu cầu).

**Realtime – Socket.IO (`@nestjs/websockets`, `@nestjs/platform-socket.io`)**
- [ ] `NotificationsGateway` namespace `/ws`: `handleConnection` verify token từ `auth.token` (lấy qua `GET /auth/socket-token` của TV1) → join `user:{id}`; từ chối nếu token sai.
- [ ] `chat`: `POST /conversations {listingId}` (tạo/lấy), `GET /conversations`, `GET /conversations/:id/messages?cursor=`; socket `chat:send` → lưu DB → emit `chat:new` tới room `conv:{id}` + `user:{otherId}`; `chat:read`; **bộ lọc giao dịch ngoài sàn (BR-22)**:
  ```ts
  const PHONE = /(\+?84|0)(\s?|\.|-)?\d{2,3}(\s?|\.|-)?\d{3}(\s?|\.|-)?\d{3,4}/g;
  const BANK  = /\b\d{9,16}\b/g;
  const LINKS = /(zalo\.me|facebook\.com|fb\.com|m\.me|t\.me)\S*/gi;
  // vi phạm → content thay bằng "***", flagged=true, gửi kèm system message cảnh báo Escrow
  ```
  Escape HTML đầu ra (React tự escape – không dùng `dangerouslySetInnerHTML`).
- [ ] `offers` (BR-20/21): `POST /offers {listingId, amount}` (≥ 50% giá, ≤ 3 lần/24h, không phải đồ của mình, listing ACTIVE) → tạo message type OFFER trong hội thoại; `PATCH /offers/:id {action: ACCEPT|REJECT|COUNTER, counterAmount?}` (chỉ seller; buyer được ACCEPT counter) → ACCEPTED đặt `expiresAt = +24h`; cron hết hạn → `EXPIRED`. Emit socket `offer:update`. TV1 đọc offer ACCEPTED khi thêm giỏ.
- [ ] Thông báo: `@OnEvent('order.paid'|'order.shipped'|'order.delivered'|'order.released'|'order.cancelled'|'dispute.opened'|'dispute.resolved'|'listing.approved'|'listing.rejected')` → tạo `Notification` + emit `notify:new` tới `user:{id}`. `GET /notifications`, `PATCH /notifications/read-all`.
- [ ] FE: `lib/socket.ts` (singleton, tự reconnect), `NotificationBell` (badge số chưa đọc, dropdown, toast khi có mới), `/tai-khoan/tin-nhan` (2 cột: danh sách hội thoại | khung chat; thẻ sản phẩm ở đầu; **thẻ Offer** có nút Chấp nhận/Từ chối/Trả giá; cảnh báo vàng khi tin bị lọc), `ChatDrawer` mở từ PDP, modal **Trả giá** ở PDP. `track('chat_start')`, `track('make_offer')`.

**AI – module `recommend` (TypeScript, không cần service Python)**
- [ ] **Sản phẩm tương tự (content-based):** vector hóa `searchText` bằng TF-IDF (tự viết hoặc thư viện `natural`) + one-hot category/brand/condition, khoảng giá chuẩn hóa → cosine similarity; tính sẵn khi khởi động/cron mỗi giờ, cache top-12 mỗi listing trong bộ nhớ. `GET /listings/:id/similar`.
- [ ] **"Người xem cũng xem" (co-view):** từ bảng `Event` (`product_view` cùng `sessionId`) đếm cặp listing đồng xuất hiện → `GET /listings/:id/also-viewed`.
- [ ] **Gợi ý cho bạn** trang chủ: dựa trên danh mục/brand user xem nhiều nhất 30 ngày (Event) → nếu khách mới: phổ biến nhất.
- [ ] **Gợi ý định giá đồ cũ** `POST /recommend/price {categoryId, brandId, conditionGrade, originalPrice?}`:
  ```
  pool = listings SOLD cùng category (+brand nếu ≥ 5 mẫu) trong 180 ngày
  base = median(price của pool)   | nếu thiếu dữ liệu: originalPrice * 0.45
  hệ số tình trạng: NEW_TAG 1.0 · LIKE_NEW 0.85 · GOOD 0.7 · FAIR 0.5 · UPCYCLED 0.9
  gợi ý = base * hệ số  →  trả {low: P25*hs, mid, high: P75*hs, sampleSize}
  ```
  (Tùy chọn nếu dư giờ: gọi Gemini Vision gợi ý danh mục/màu từ ảnh đầu tiên.)
- [ ] FE: khối "Sản phẩm tương tự" & "Người xem cũng xem" ở PDP, "Gợi ý cho bạn" ở trang chủ, ô **AI gợi ý giá** trong wizard đăng tin (thanh low–mid–high, nút "Dùng giá này").

**✅ Kết quả N4:** 2 trình duyệt chat realtime, trả giá → chấp nhận → buyer mua theo giá offer; thông báo bật khi TV1 đổi trạng thái đơn; PDP có gợi ý; wizard có AI định giá. **PR 21:00.**

---

### 🟩 NGÀY 5 – Responsive, Hiệu năng, Ráp nối, Báo cáo
- [ ] Rà responsive 360 / 768 / 1280 px cho toàn bộ trang của bạn + layout chung (header thu gọn, bottom nav, filter sheet, nút "Mua ngay" sticky ở PDP).
- [ ] Tối ưu Lighthouse các trang storefront (TV3 đo): `next/image` (sizes, priority cho ảnh hero/ảnh đầu PDP, Cloudinary `f_auto,q_auto,w_…`), ISR `revalidate: 300` cho trang chủ/danh mục, lazy-load bản đồ & chat, giảm JS client (Server Components), `alt` đầy đủ, contrast, `aria-label` cho icon button, heading đúng thứ tự.
- [ ] Ráp nối: SEO helpers thật của TV3 vào PDP/danh mục; `FlashSaleStrip` vào trang chủ; kiểm tra ảnh seed hiển thị đúng; dữ liệu seed lớn → kiểm tra tốc độ `/listings` (thêm index nếu chậm).
- [ ] Kiểm thử chức năng UI (bảng test case: tìm kiếm, lọc, PDP, đăng tin, duyệt, bản đồ, chat, offer, đánh giá) → gửi TV3 cho Chương 7.
- [ ] **Báo cáo:** Chương 1 (bối cảnh, lý do chọn đề tài, mục tiêu, phạm vi), Chương 2 (C2C, re-commerce & kinh tế tuần hoàn, escrow, so sánh Vinted/Depop/Chợ Tốt/Shopee, công nghệ), Chương 4.2 (giao diện + ảnh chụp, thuật toán Haversine & định giá & gợi ý TF-IDF, Socket.IO). Gửi TV3 trước **17:00 N5**.
- [ ] Demo: bạn thao tác phần **tìm kiếm/lọc → gần tôi → PDP → chat & trả giá → đăng tin có AI định giá**.

---

## 4. Checklist bàn giao cuối cùng
- [ ] Mọi trang của bạn responsive và không lỗi console.
- [ ] Không dùng `dangerouslySetInnerHTML` với nội dung người dùng (nếu bắt buộc → DOMPurify).
- [ ] Upload kiểm MIME/kích thước; API listing có kiểm quyền chủ sở hữu.
- [ ] Gọi `track()` đủ: `product_view, search, filter_apply, chat_start, make_offer`.
- [ ] Ảnh chụp: trang chủ, tìm kiếm + bộ lọc (desktop & mobile), PDP, shop, wizard đăng tin + AI giá, duyệt tin, gần tôi, điểm tái chế, chat + offer, thông báo, đánh giá.

