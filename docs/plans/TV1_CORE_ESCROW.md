# TV1 – GIAO DỊCH & ESCROW (Backend lõi + màn hình giao dịch)
**Nhánh:** `tv1/core-escrow` (nhánh con tùy chọn: `tv1/n1-auth`, `tv1/n2-checkout`, `tv1/n3-order-lifecycle`, `tv1/n4-dispute-wallet`)
**Đọc trước:** [00_QUY_UOC_CHUNG.md](./00_QUY_UOC_CHUNG.md)

> [!IMPORTANT]
> Bạn giữ **phần bị hỏi nhiều nhất khi bảo vệ**: Escrow, thanh toán, bảo mật. Bạn cũng là người **dựng repo sáng N1** – hai bạn còn lại chờ bạn push `develop` (hạn chót **10:30 N1**).

---

## 1. Phạm vi sở hữu

| Lớp | Thuộc về bạn |
|---|---|
| Prisma | `base.prisma`, `auth.prisma`, `order.prisma` |
| Backend modules | `common/`, `prisma/`, `contracts/` (khởi tạo), `auth`, `users`, `cart`, `checkout`, `payments`, `orders`, `escrow`, `ledger`, `shipping`, `disputes`, `wallet`, `documents`, `audit` |
| Shared | `packages/shared/src/{enums.ts, labels.ts, business-rules.ts, events.ts, types.ts}` |
| Frontend | `/dang-nhap`, `/dang-ky`, `/quen-mat-khau`, `/gio-hang`, `/thanh-toan`, `/thanh-toan/ket-qua`, `/tai-khoan/don-mua[/code]`, `/tai-khoan/vi`, `/tai-khoan/ho-so`, `/kenh-nguoi-ban/don-ban[/code]`, `/verify/[code]`, `/admin/khieu-nai`, `/admin/rut-tien`, `/admin/nguoi-dung`, `/admin/nhat-ky` |
| Component cung cấp | `lib/api.ts`, `hooks/useAuth.ts`, `components/auth/RequireAuth.tsx`, `components/order/*` (EscrowStepper, EscrowBadge, OrderStatusBadge, Countdown) |

## 2. Giao tiếp với người khác
| Bạn **cung cấp** | Cho ai | Hạn |
|---|---|---|
| Repo skeleton + schema + module rỗng + stub contract | TV2, TV3 | **N1 10:30** |
| Guards/decorators (`@Public`, `@Roles`, `@CurrentUser`), `lib/api.ts`, `useAuth` | TV2, TV3 | N1 tối |
| `SHIPPING_SERVICE` (phí ship) | TV2 (PDP ước tính phí) | N2 tối |
| `GET /auth/socket-token` | TV2 | N1 tối |
| Phát domain events `order.*`, `dispute.*`, `user.registered`, `cart.updated` | TV2, TV3 | N2–N4 |
| `EscrowBadge` component | TV2 | N2 |

| Bạn **sử dụng** | Từ ai | Trong lúc chờ |
|---|---|---|
| `VOUCHER_SERVICE.quote/consume/release` | TV3 (N1 tối) | dùng stub (discount = 0) |
| `MapPicker` | TV2 (N3) | nhập lat/lng thủ công / chọn địa chỉ có sẵn |
| `track()` | TV3 (N1) | stub no-op |
| Layout, component UI | TV2 (N1 chiều) | dùng shadcn tạm |

---

## 3. LỘ TRÌNH 5 NGÀY

### 🟦 NGÀY 1 – Dựng nền móng + Xác thực & Bảo mật
**Mục tiêu cuối ngày:** Cả nhóm chạy được repo; đăng ký/đăng nhập/đăng xuất bằng JWT cookie an toàn; RBAC; khóa tài khoản; login log; audit log.

**Buổi sáng (08:00 – 10:30) – DỰNG REPO (ưu tiên số 1)**
- [ ] Tạo repo GitHub `reloop`, nhánh `main`, `develop`, bật branch protection (PR + 1 review), mời TV2/TV3.
- [ ] Monorepo pnpm: `pnpm-workspace.yaml` (`apps/*`, `packages/*`), `apps/web` (Next 14), `apps/api` (Nest 10), `packages/shared`.
- [ ] `docker-compose.yml`: `postgres:16` (user/pass/db = reloop), `axllent/mailpit` (1025/8025).
- [ ] Prisma multi-file: copy **nguyên văn** 5 file schema ở Mục 5.3 file quy ước → `pnpm prisma db push` chạy OK.
- [ ] `PrismaService` + `PrismaModule` (global).
- [ ] Tạo **toàn bộ module rỗng** (Nest CLI `nest g module modules/<tên>`) cho cả 3 người, đăng ký vào `app.module.ts` → **từ nay chỉ bạn sửa app.module**.
- [ ] `contracts/` + stub `VoucherStubService`, `GreenPointStubService` (TV3 sẽ thay); `EventEmitterModule.forRoot()`.
- [ ] `packages/shared`: `business-rules.ts` (copy Mục 6), `events.ts`, `enums.ts`, `labels.ts`.
- [ ] Next: `next.config.js` rewrites `/api/v1/:path*` → API; `lib/tracking.ts` stub `export const track = (..._a:any[]) => {}`; `lib/seo.ts` stub.
- [ ] `main.ts`: `app.setGlobalPrefix('api/v1')`, `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })`, `helmet()`, `cookieParser()`, CORS chỉ `WEB_URL`.
- [ ] Global exception filter → format lỗi `{statusCode, code, message}`.
- [ ] `.env.example`, `README.md` (cách chạy). **Push `develop` → nhắn nhóm.**

**Buổi chiều + tối – AUTH & BẢO MẬT**
- [ ] `auth` module:
  - `POST /auth/register` – DTO: email, password (regex mạnh), fullName, username, referralCode?; `bcrypt.hash(pw, 12)`; sinh `referralCode` (nanoid 8); tạo `Wallet`; emit `user.registered`.
  - `POST /auth/login` – kiểm tra `isLocked/lockedUntil`; sai → `failedLoginCount++`, đủ 5 → khóa 15 phút; ghi `LoginLog` mọi lần (kể cả email không tồn tại, `reason`); thành công → reset đếm.
  - Phát cookie: `access_token` (JWT 15m, payload `{sub, role, tv: tokenVersion}`), `refresh_token` (7d, `path=/api/v1/auth`), `HttpOnly; Secure(prod); SameSite=Strict`.
  - `POST /auth/refresh` (rotation: kiểm `tokenVersion`), `POST /auth/logout`, `GET /auth/me`, `GET /auth/socket-token` (JWT 5 phút).
  - `POST /auth/change-password` → `tokenVersion++` (thu hồi mọi phiên) + audit.
  - `POST /auth/otp/send|verify` – OTP **mô phỏng** (log ra console, mã 6 số, hết hạn 5 phút) → `phoneVerified = true`.
- [ ] `common/`: `JwtAuthGuard` (global, bỏ qua `@Public()`), `RolesGuard` + `@Roles()`, `@CurrentUser()`, `CsrfGuard` (double-submit: so cookie `csrf_token` với header `X-CSRF-Token`, bỏ qua GET và route `@SkipCsrf()`), `@nestjs/throttler` (login: 5 req/phút/IP).
- [ ] `audit` module: `@Audit('ACTION')` decorator + `AuditInterceptor` ghi `AuditLog` (actor, ip, entity, before/after).
- [ ] Seed fixtures: `prisma/seed/fixtures/users.ts` – 6 tài khoản Mục 11.
- [ ] FE: `lib/api.ts` (fetch `credentials:'include'`, tự gắn `X-CSRF-Token` đọc từ cookie, tự gọi `/auth/refresh` khi 401 rồi thử lại 1 lần), `useAuth` (SWR `/auth/me`), trang `/dang-nhap`, `/dang-ky` (react-hook-form + zod, hiển thị lỗi khóa tài khoản), `RequireAuth`.

**Đoạn code then chốt – khóa tài khoản**
```ts
if (user.lockedUntil && user.lockedUntil > new Date()) throw new ForbiddenException({ code: 'ACCOUNT_LOCKED' });
const ok = await bcrypt.compare(dto.password, user.passwordHash);
if (!ok) {
  const failed = user.failedLoginCount + 1;
  await prisma.user.update({ where: { id: user.id }, data: {
    failedLoginCount: failed >= BR.LOGIN.MAX_FAILED ? 0 : failed,
    lockedUntil: failed >= BR.LOGIN.MAX_FAILED ? addMinutes(new Date(), BR.LOGIN.LOCK_MINUTES) : null } });
  await logLogin(dto.email, ip, ua, false, 'WRONG_PASSWORD', user.id);
  throw new UnauthorizedException({ code: 'INVALID_CREDENTIALS' });
}
```

**✅ Kết quả N1:** đăng ký → đăng nhập → `/auth/me` → refresh → logout chạy; sai 5 lần bị khóa; bảng `login_logs`, `audit_logs` có dữ liệu. **PR 21:00 → develop.**
**Gợi ý prompt AI:** *"Viết NestJS AuthModule với JWT trong HttpOnly cookie, refresh rotation dùng tokenVersion, CSRF double-submit guard, throttler, Prisma model User sau: …"*

---

### 🟦 NGÀY 2 – Giỏ hàng, Checkout, Thanh toán VNPay/VietQR, Sổ cái
**Mục tiêu:** Người mua thêm giỏ → checkout (tách đơn theo người bán, phí ship, phí bảo vệ, voucher) → thanh toán VNPay Sandbox → đơn `PAID_HELD`, ledger cân bằng.

- [ ] **Đăng ký VNPay Sandbox** (sandbox.vnpayment.vn → nhận `TmnCode`, `HashSecret`) và PayOS (my.payos.vn, tài khoản test) ngay đầu ngày.
- [ ] `shipping` module – `ShippingService.quote()` (Haversine + bậc cân nặng theo `BR.SHIPPING`), export `SHIPPING_SERVICE`.
- [ ] `cart` module: `GET /cart` (nhóm theo seller, đánh dấu item không còn `ACTIVE`), `POST /cart {listingId, offerId?}` (chặn mua đồ của chính mình – BR-15; offer phải `ACCEPTED`, đúng buyer, chưa hết hạn), `DELETE /cart/:listingId`; emit `cart.updated`.
- [ ] `checkout` module:
  - `POST /checkout/quote {addressId, voucherCode?}` → trả về từng đơn con: subtotal, shippingFee, protectionFee, discount, total + tổng.
  - `POST /checkout {addressId, voucherCode?, provider: 'VNPAY'|'PAYOS'|'WALLET'}` – **1 transaction**:
    1. `SELECT ... FOR UPDATE` các listing, kiểm tra `status='ACTIVE'` (hoặc RESERVED đã hết hạn) → nếu không: `409 LISTING_NOT_AVAILABLE`.
    2. Set `RESERVED`, `reservedUntil = now + 15'`.
    3. Tạo `Payment(PENDING)` + n `Order(PENDING_PAYMENT)` + `OrderItem` (snapshot giá; giá offer nếu có) + `OrderStatusHistory`.
    4. `voucherService.consume(...)` trong cùng tx.
    5. Ghi `utmSource/medium/campaign` từ cookie `rl_utm`, `deviceType` từ UA.
  - Trả về `paymentUrl` (VNPay) / `checkoutUrl + qrCode` (PayOS) / xử lý ngay nếu WALLET (đủ số dư).
- [ ] `payments` module:
  - `VnpayService.createPaymentUrl(payment, ip)` & `verify(query)` (code bên dưới).
  - `GET /payments/vnpay/ipn` (`@Public @SkipCsrf`) → `processPaymentResult()` **idempotent**: chữ ký sai → `97`; không thấy payment → `01`; đã xử lý → `02`; sai số tiền → `04`; OK → `00`.
  - `GET /payments/vnpay/return` → verify chữ ký, **ở môi trường sandbox/localhost gọi cùng `processPaymentResult()`** (vì VNPay không gọi được IPN về localhost – ghi rõ hạn chế này trong báo cáo; khi deploy dùng IPN thật).
  - `POST /payments/payos/webhook` → verify `signature` (HMAC-SHA256 checksum key) → cùng processor.
  - Thanh toán lỗi → `Payment FAILED`, đơn `CANCELLED`, listing về `ACTIVE`, `voucherService.release()`.
- [ ] `ledger` module – `LedgerService.post(txnGroup, entries[], tx)`: **assert Σdebit = Σcredit**, nếu lệch throw. Khi thanh toán thành công, mỗi đơn:
  `Nợ BUYER_EXTERNAL total` / `Có ESCROW_HOLDING total` + tạo `Escrow(HELD, amountHeld=total)`; set đơn `PAID_HELD`, `shipDeadline = now + 48h`, listing `SOLD`; emit `order.paid`.
- [ ] Cron (`@nestjs/schedule`, mỗi phút): giải phóng listing `RESERVED` quá `reservedUntil` của payment còn `PENDING` → hủy đơn.
- [ ] FE: `/gio-hang` (nhóm theo shop, cảnh báo "Đã có người mua"), `/thanh-toan` (chọn địa chỉ – tạm dropdown, `VoucherInput` của TV3, chọn phương thức, checkbox điều khoản Escrow, **đếm ngược 15:00**), `/thanh-toan/ket-qua` (đọc query VNPay → gọi API lấy trạng thái thật, KHÔNG tin query). Gọi `track('add_to_cart'|'begin_checkout'|'add_payment_info'|'purchase')`.
- [ ] `EscrowBadge` component giao cho TV2.

**VNPay – tạo URL & kiểm tra chữ ký**
```ts
import * as crypto from 'crypto'; import * as qs from 'qs';
function sortObject(o: Record<string, string>) {
  return Object.keys(o).sort().reduce((r, k) => { r[k] = encodeURIComponent(o[k]).replace(/%20/g, '+'); return r; }, {} as any);
}
createPaymentUrl(p: Payment, ip: string) {
  const params = sortObject({
    vnp_Version: '2.1.0', vnp_Command: 'pay', vnp_TmnCode: env.VNP_TMN_CODE, vnp_Locale: 'vn', vnp_CurrCode: 'VND',
    vnp_TxnRef: p.code, vnp_OrderInfo: `Thanh toan ky quy ${p.code}`, vnp_OrderType: 'other',
    vnp_Amount: String(p.amount * 100), vnp_ReturnUrl: env.VNP_RETURN_URL, vnp_IpAddr: ip,
    vnp_CreateDate: formatInTimeZone(new Date(), 'Asia/Ho_Chi_Minh', 'yyyyMMddHHmmss'),
    vnp_ExpireDate: formatInTimeZone(addMinutes(new Date(), 15), 'Asia/Ho_Chi_Minh', 'yyyyMMddHHmmss'),
  });
  const signData = qs.stringify(params, { encode: false });
  const hash = crypto.createHmac('sha512', env.VNP_HASH_SECRET).update(Buffer.from(signData, 'utf-8')).digest('hex');
  return `${env.VNP_URL}?${signData}&vnp_SecureHash=${hash}`;
}
verify(query: Record<string, string>) {
  const { vnp_SecureHash, vnp_SecureHashType, ...rest } = query;
  const signData = qs.stringify(sortObject(rest), { encode: false });
  const check = crypto.createHmac('sha512', env.VNP_HASH_SECRET).update(Buffer.from(signData, 'utf-8')).digest('hex');
  return crypto.timingSafeEqual(Buffer.from(check), Buffer.from(vnp_SecureHash ?? ''));
}
```

**Checkout – khóa hàng chống bán trùng**
```ts
await prisma.$transaction(async (tx) => {
  const rows = await tx.$queryRaw<{ id: number; status: string; reservedUntil: Date | null }[]>`
    SELECT id, status, "reservedUntil" FROM "Listing" WHERE id IN (${Prisma.join(ids)}) FOR UPDATE`;
  const bad = rows.filter(r => !(r.status === 'ACTIVE' || (r.status === 'RESERVED' && r.reservedUntil! < new Date())));
  if (bad.length) throw new ConflictException({ code: 'LISTING_NOT_AVAILABLE', listingIds: bad.map(b => b.id) });
  await tx.listing.updateMany({ where: { id: { in: ids } }, data: { status: 'RESERVED', reservedUntil: addMinutes(new Date(), BR.RESERVE_MINUTES) } });
  // ... tạo payment, orders, consume voucher
}, { isolationLevel: 'ReadCommitted' });
```

**✅ Kết quả N2:** thanh toán VNPay sandbox thành công (thẻ test NCB `9704198526191432198`, tên `NGUYEN VAN A`, ngày phát hành `07/15`, OTP `123456`), đơn `PAID_HELD`, ledger cân bằng, 2 tab cùng mua 1 SP → tab sau nhận 409. **PR 21:00.**

---

### 🟦 NGÀY 3 – Vòng đời đơn hàng, Escrow tự động, Chứng từ PDF/QR
**Mục tiêu:** Đơn đi hết state machine: `PAID_HELD → SHIPPED → DELIVERED → COMPLETED → RELEASED`; cron 48h/72h; PDF biên nhận có QR xác thực.

- [ ] `orders` module – **OrderStateMachine** (bảng chuyển trạng thái hợp lệ; mọi chuyển đổi qua 1 hàm `transition(orderId, to, actorId, note, tx)` → ghi `OrderStatusHistory`, emit event). Chuyển sai → `409 INVALID_TRANSITION`.
  ```ts
  const ALLOWED: Record<OrderStatus, OrderStatus[]> = {
    PENDING_PAYMENT: ['PAID_HELD', 'CANCELLED'],
    PAID_HELD: ['SHIPPED', 'CANCELLED_REFUNDED'],
    SHIPPED: ['DELIVERED'],
    DELIVERED: ['COMPLETED', 'DISPUTED'],
    DISPUTED: ['REFUNDED', 'PARTIAL_REFUND', 'COMPLETED'],
    COMPLETED: ['RELEASED'], RELEASED: [], CANCELLED: [], CANCELLED_REFUNDED: [], REFUNDED: [], PARTIAL_REFUND: [],
  };
  ```
- [ ] API người mua: `GET /orders?role=buyer&status=`, `GET /orders/:code` (**chặn IDOR**: chỉ buyer/seller của đơn hoặc ADMIN), `POST /orders/:code/cancel` (chỉ khi `PAID_HELD` → hoàn 100% – BR-47), `POST /orders/:code/confirm-received` (DELIVERED → COMPLETED → giải ngân).
- [ ] API người bán: `GET /orders?role=seller`, `POST /orders/:code/ship {carrier, trackingCode?}` (tạo `Shipment`, sinh `trackingCode` mock `GHN` + 10 số nếu không nhập, `handoverToken` = nanoid 24), `POST /orders/:code/reject` (→ `CANCELLED_REFUNDED`).
- [ ] Giao hàng mô phỏng: `POST /shipping/mock-webhook {trackingCode, status:'DELIVERED'}` (ADMIN/dev) và `POST /orders/handover/:token` (người mua quét QR khi nhận trực tiếp) → `DELIVERED`, `inspectionDeadline = now + 72h`.
- [ ] `escrow` module:
  - `release(orderId, tx)`: tính `commissionRate` (5% nếu seller tạo tài khoản < 30 ngày, ngược lại 8%), `commission = round(subtotal * rate)`; `net = subtotal + shippingFee - commission`.
    Bút toán: `Nợ ESCROW_HOLDING total` / `Có SELLER_WALLET net` + `Có PLATFORM_REVENUE (commission + protectionFee)` + (nếu có discount do sàn trả: `Nợ PLATFORM_REVENUE discount`) → đảm bảo cân bằng. `Wallet.pending += net`; Escrow `RELEASED`; đơn `RELEASED`; emit `order.released`.
  - `refund(orderId, amount, tx)`: `Nợ ESCROW_HOLDING amount` / `Có BUYER_WALLET amount` (sandbox: hoàn về ví ReLoop; ghi chú có thể gọi VNPay refund API), `Wallet.available(buyer) += amount`.
- [ ] Cron (`@Cron(EVERY_5_MINUTES)`):
  - `PAID_HELD` quá `shipDeadline` → `CANCELLED_REFUNDED` + hoàn 100% + trừ `reputationScore` người bán 0.2.
  - `DELIVERED` quá `inspectionDeadline` → `COMPLETED` (actor = SYSTEM) → `release`.
  - `Wallet.pending` → `available` sau 24h (dựa trên `Order.releasedAt`).
  - **Đối soát** hằng đêm: Σ(credit−debit) tài khoản ESCROW_HOLDING = Σ `amountHeld - refundedAmount` của Escrow `HELD` → ghi kết quả vào AuditLog `LEDGER_RECONCILE` (OK/MISMATCH).
  - Mẹo demo: biến môi trường `TIME_SCALE=60` để 72h → 72 phút; thêm `POST /admin/dev/run-jobs` (ADMIN) chạy cron ngay.
- [ ] `documents` module:
  - `verifyCode = HMAC_SHA256(RECEIPT_HMAC_SECRET, orderCode|total|paidAt).slice(0,16).toUpperCase()`.
  - `GET /orders/:code/receipt.pdf` (pdfkit, font Be Vietnam Pro TTF để có tiếng Việt): logo, mã đơn, người mua/bán, bảng tiền (subtotal, ship, phí bảo vệ, giảm giá, tổng), **trạng thái ký quỹ**, điều khoản Escrow, QR (`qrcode` lib) trỏ `WEB_URL/verify/{verifyCode}`.
  - `GET /verify/:code` (public) → trả thông tin rút gọn + "Chứng từ hợp lệ" / "Không hợp lệ".
  - QR bàn giao (`handoverToken`) hiển thị trên phiếu gửi hàng của người bán.
- [ ] FE: `/tai-khoan/don-mua` (tabs trạng thái), `/tai-khoan/don-mua/[code]` với **EscrowStepper** (5 bước, bước hiện tại nhấp nháy, đếm ngược 48h/72h), nút Hủy / Đã nhận hàng / Khiếu nại (link sang N4) / Tải PDF; `/kenh-nguoi-ban/don-ban/[code]` (nhập vận đơn, in phiếu có QR, đếm ngược hạn gửi); `/verify/[code]`.

**✅ Kết quả N3:** demo trọn luồng 1 đơn đến `RELEASED`, ví người bán tăng đúng `net`, PDF tải được và quét QR ra trang xác thực; cron tự hoàn tiền đơn quá hạn. **PR 21:00.**

---

### 🟦 NGÀY 4 – Khiếu nại & Phân xử, Ví & Rút tiền, Admin tài chính
**Mục tiêu:** Luồng tranh chấp hoàn chỉnh (BR-50 → BR-54), ví + rút tiền (BR-46), các trang admin của bạn.

- [ ] `disputes` module:
  - `POST /disputes {orderCode, reason, description, evidenceUrls[]}` – chỉ buyer của đơn, đơn `DELIVERED` & còn trong `inspectionDeadline`, **≥1 bằng chứng** (upload qua endpoint uploads của TV2 hoặc Cloudinary unsigned preset) → đơn `DISPUTED`, `sellerDeadline = +48h`, `slaDeadline = +5 ngày`; emit `dispute.opened`.
  - `POST /disputes/:id/respond {action: 'ACCEPT_REFUND'|'PROPOSE_PARTIAL'|'REJECT', amount?, message, evidenceUrls[]}` – chỉ seller. ACCEPT_REFUND → xử lý hoàn luôn.
  - Cron: quá `sellerDeadline` chưa phản hồi → tự xử người mua thắng (BR-52).
  - `POST /admin/disputes/:id/resolve {result: 'REFUND'|'PARTIAL'|'REJECT', refundAmount?, resolution}` (`@Roles('ADMIN')`, `@Audit('RESOLVE_DISPUTE')`):
    - REFUND → `escrow.refund(total)` → đơn `REFUNDED`.
    - PARTIAL → refund phần, phần còn lại release (tính hoa hồng trên phần còn lại) → `PARTIAL_REFUND`.
    - REJECT → `COMPLETED` → release.
  - Người bán thua `NOT_AS_DESCRIBED` → `reputationScore -= 0.5`; thua ≥ 3 lần/30 ngày → `riskFlag = true` (BR-04/54).
- [ ] `wallet` module: `GET /wallet` (available, pending, lịch sử = LedgerEntry theo userId), `POST /wallet/withdraw` (chỉ `kycStatus=VERIFIED`, ≥ 50.000đ, ≤ available, ≤ 3 lệnh/ngày) → trừ `available` ngay (giữ chỗ) + ledger `Nợ SELLER_WALLET / Có PAYOUT_EXTERNAL` khi duyệt; từ chối → hoàn lại available.
- [ ] `POST /users/kyc` (upload ảnh CCCD mô phỏng → `PENDING`), `PATCH /admin/users/:id/kyc` (ADMIN duyệt).
- [ ] Admin API: `GET /admin/disputes?status=`, `GET /admin/withdrawals`, `PATCH /admin/withdrawals/:id`, `GET /admin/users` (lọc riskFlag, kyc), `PATCH /admin/users/:id/lock`, `GET /admin/audit-logs`, `GET /admin/ledger/reconcile`.
- [ ] FE:
  - Form khiếu nại trong `/tai-khoan/don-mua/[code]` (lý do, mô tả, upload ảnh/video, preview).
  - Người bán phản hồi khiếu nại trong `/kenh-nguoi-ban/don-ban/[code]`.
  - `/admin/khieu-nai`: danh sách + **trang phân xử 2 cột** (bằng chứng người mua | người bán), timeline đơn, nút quyết định + nhập số tiền hoàn, hiển thị SLA còn lại.
  - `/admin/rut-tien`, `/admin/nguoi-dung` (KYC, khóa), `/admin/nhat-ky` (bảng audit + login logs, lọc theo action/IP).
  - `/tai-khoan/vi`: thẻ số dư khả dụng/chờ, bảng giao dịch, form rút tiền.

**✅ Kết quả N4:** 3 kịch bản khiếu nại (hoàn toàn bộ / một phần / bác) chạy đúng tiền & ledger; rút tiền có duyệt; audit log ghi đủ. **PR 21:00.**

---

### 🟦 NGÀY 5 – Kiểm thử bảo mật, Ráp nối, Báo cáo
- [ ] **Bộ test bảo mật** (Jest e2e + supertest hoặc Postman collection – lưu `docs/tests/security.postman.json`), chụp ảnh kết quả:
  | # | Ca kiểm thử | Kỳ vọng |
  |---|---|---|
  | 1 | SQLi `email: "' OR 1=1--"` ở login, `q` ở search | 401 / không lỗi SQL |
  | 2 | XSS `<script>alert(1)</script>` trong mô tả/chat | hiển thị dạng text |
  | 3 | CSRF – POST không có `X-CSRF-Token` | 403 |
  | 4 | IDOR – buyer2 xem đơn của buyer1 | 403 |
  | 5 | Brute-force 6 lần sai mật khẩu | khóa 15 phút + log |
  | 6 | Sửa `vnp_Amount` trong IPN | `RspCode 97/04`, đơn không đổi |
  | 7 | Gửi lại IPN đã xử lý (replay) | `RspCode 02`, không ghi ledger lần 2 |
  | 8 | 2 người cùng checkout 1 SP | 1 thành công, 1 nhận 409 |
  | 9 | USER gọi API `/admin/*` | 403 |
  | 10 | Hết hạn access token | tự refresh, phiên tiếp tục |
- [ ] Kiểm tra lại toàn bộ luồng trên dữ liệu seed của TV3 (đơn cũ có ledger cân bằng → chạy `/admin/ledger/reconcile` = OK).
- [ ] Ráp nối: thay dropdown địa chỉ bằng `MapPicker` (TV2), xác nhận event `order.*` hiển thị thông báo realtime (TV2), email (TV3), voucher thật (TV3).
- [ ] Hỗ trợ TV3 deploy API (biến môi trường VNPay, IPN URL công khai trên Render).
- [ ] **Báo cáo:** Chương 3 (use case, bảng BR, state machine, ERD, kiến trúc, sequence thanh toán), Chương 4.1 (thanh toán & verify chữ ký, escrow & ledger kép, cron, PDF/QR, bảo mật – kèm code minh họa), Chương 7 phần bảng test bảo mật. Gửi TV3 trước **17:00 N5**.
- [ ] Demo: bạn thao tác phần **thanh toán → người bán gửi → xác nhận → giải ngân → khiếu nại → phân xử**.

---

## 4. Checklist bàn giao cuối cùng
- [ ] Mọi chuyển trạng thái đơn đi qua `transition()` và có lịch sử.
- [ ] Không chỗ nào cập nhật trạng thái thanh toán từ Return URL mà không verify chữ ký.
- [ ] Ledger: mọi `txnGroup` cân bằng; reconcile = OK.
- [ ] Tất cả endpoint của bạn có guard + DTO validate + kiểm tra quyền sở hữu.
- [ ] Ảnh chụp: checkout, VNPay sandbox, kết quả thanh toán, EscrowStepper, PDF, verify, phân xử, ví, audit log, kết quả test bảo mật.

