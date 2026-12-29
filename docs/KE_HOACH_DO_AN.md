# KẾ HOẠCH CHI TIẾT ĐỒ ÁN CUỐI KỲ – ECOM430984
## Đề tài: Sàn TMĐT Đồ cũ & Thời trang tái chế (C2C Re-commerce) có cơ chế Ký quỹ (Escrow)
**Tên dự án gợi ý:** **ReLoop** – *"Mua bán đồ cũ an tâm – Tiền giữ hộ, hàng đúng mô tả"*

> [!IMPORTANT]
> Mọi mục dưới đây đều được ánh xạ về **7 yêu cầu bắt buộc** trong file đề (xem bảng đối chiếu ở Mục 15). Phần nghiệp vụ Escrow (Mục 3) là "linh hồn" của đề tài — đây là phần giảng viên sẽ hỏi sâu nhất khi bảo vệ.

---

## 1. Định nghĩa hệ thống (Yêu cầu I.1)

### 1.1 Bảng tóm tắt định nghĩa hệ thống

| Thành phần | Nội dung |
|---|---|
| **Mô hình TMĐT** | **C2C Marketplace (Re-commerce)** – nền tảng trung gian kết nối người bán cá nhân và người mua cá nhân, sàn **giữ tiền ký quỹ (Escrow)** và thu phí hoa hồng; kết hợp yếu tố **Social Commerce** (theo dõi shop, chat, đánh giá) và **Circular Economy** (thời trang tái chế, điểm xanh). |
| **Đối tượng người dùng** | Người mua (Buyer), Người bán cá nhân (Seller – cùng 1 tài khoản có thể vừa mua vừa bán), Kiểm duyệt viên (Moderator), Quản trị viên tài chính/khiếu nại (Admin), Khách vãng lai (Guest). |
| **Dịch vụ TMĐT tích hợp** | ① Thanh toán **VNPay Sandbox** + **VietQR động (PayOS sandbox)** vào tài khoản ký quỹ; ② **QR Code + PDF "Biên nhận ký quỹ"/hóa đơn có mã xác thực HMAC**, QR bàn giao hàng; ③ **Bản đồ Leaflet + OpenStreetMap/Nominatim**: tính phí ship theo khoảng cách, tìm đồ cũ gần tôi, bản đồ điểm thu gom tái chế; ④ **Realtime Socket.IO**: chat người mua–bán, trả giá (Make an Offer), thông báo trạng thái Escrow; ⑤ **AI**: gợi ý sản phẩm (content-based + co-view) và **gợi ý định giá đồ cũ**; ⑥ Email tự động (Nodemailer/Resend). |
| **Kênh Tiếp thị số** | Blog "Sống xanh – Phối đồ secondhand" chuẩn SEO, Landing page chiến dịch gắn **UTM**, **Voucher/Flash Sale "Thứ 6 Xanh"**, **Referral** (mời bạn – nhận điểm), **Email bỏ giỏ hàng**, **Gamification "Điểm Xanh/Green Points"** (đổi voucher), Social Sharing + OG tags. |
| **Bài toán Trực quan hóa** | Giám sát **dòng tiền Escrow** (đang giữ / đã giải ngân / hoàn tiền), **phễu chuyển đổi**, **hiệu quả kênh UTM ra đơn**, **Geo-map đơn hàng theo tỉnh**, **tỷ lệ tranh chấp theo danh mục/người bán**, **tác động môi trường (kg CO₂ tiết kiệm)**, **giám sát an toàn**: lỗi thanh toán, đăng nhập bất thường, hủy đơn bất thường, click ảo referral. |

### 1.2 Bài toán nghiệp vụ cần giải quyết
| Vấn đề thực tế của C2C đồ cũ | Giải pháp của ReLoop |
|---|---|
| Người mua sợ chuyển khoản trước bị lừa | **Escrow**: tiền vào tài khoản sàn, chỉ giải ngân khi người mua xác nhận/hết hạn kiểm hàng |
| Người bán sợ "bom hàng", khiếu nại vô cớ | Thanh toán trước bắt buộc, khiếu nại cần bằng chứng (ảnh/video), Admin phân xử theo SLA |
| Hàng không đúng mô tả (tình trạng đồ cũ) | Chuẩn hóa **phân loại tình trạng (Condition Grade)**, bắt buộc ≥3 ảnh, số đo chi tiết |
| Khó định giá đồ cũ | **AI gợi ý giá** dựa trên thương hiệu/danh mục/tình trạng/giá gốc |
| Giao dịch ngoài sàn (lách phí) | Chat lọc SĐT/STK ngân hàng, cảnh báo; chỉ đơn qua Escrow mới được bảo vệ & đánh giá |
| Lãng phí thời trang | Điểm Xanh, bản đồ điểm thu gom tái chế, hiển thị CO₂ tiết kiệm |

---

## 2. Chuỗi giá trị & Quy trình giao dịch cốt lõi

```mermaid
flowchart LR
    A["Thu hút: SEO Blog, UTM, Referral, Flash Sale"] --> B["Khám phá: Tìm kiếm, Lọc, Gần tôi, AI gợi ý"]
    B --> C["Thương lượng: Chat, Make an Offer"]
    C --> D["Đặt hàng: Giỏ hàng tách theo người bán, Voucher"]
    D --> E["Thanh toán vào Escrow: VNPay / VietQR"]
    E --> F["Giao nhận: Người bán gửi hàng, mã vận đơn, QR bàn giao"]
    F --> G["Kiểm hàng 72h: Xác nhận hoặc Khiếu nại"]
    G --> H["Giải ngân: Ví người bán trừ phí sàn"]
    H --> I["Hậu mãi: Đánh giá 2 chiều, Điểm Xanh, Rút tiền"]
```

### 2.1 Máy trạng thái đơn hàng + Escrow (State Machine – TRỌNG TÂM)

```mermaid
stateDiagram-v2
    [*] --> PENDING_PAYMENT: Đặt hàng, khóa sản phẩm 15 phút
    PENDING_PAYMENT --> CANCELLED: Hết 15 phút hoặc thanh toán lỗi
    PENDING_PAYMENT --> PAID_HELD: IPN VNPay hợp lệ, tiền vào Escrow
    PAID_HELD --> CANCELLED_REFUNDED: Người bán từ chối hoặc quá 48h không gửi
    PAID_HELD --> SHIPPED: Người bán nhập mã vận đơn
    SHIPPED --> DELIVERED: Webhook vận chuyển hoặc quét QR bàn giao
    DELIVERED --> COMPLETED: Người mua xác nhận hoặc hết 72h tự động
    DELIVERED --> DISPUTED: Người mua khiếu nại trong 72h
    DISPUTED --> REFUNDED: Admin xử người mua thắng, trả hàng
    DISPUTED --> PARTIAL_REFUND: Admin xử chia tiền
    DISPUTED --> COMPLETED: Admin xử người bán thắng
    COMPLETED --> RELEASED: Giải ngân vào ví người bán trừ phí
    RELEASED --> [*]
    REFUNDED --> [*]
    CANCELLED --> [*]
    CANCELLED_REFUNDED --> [*]
```

---

## 3. Đặc tả nghiệp vụ & Ràng buộc (Business Rules)

### 3.1 Tác nhân & phân quyền (RBAC)
| Vai trò | Quyền chính |
|---|---|
| Guest | Xem, tìm kiếm, đọc blog, xem shop. Không chat/mua/bán |
| Member (Buyer + Seller) | Mua, chat, trả giá, khiếu nại, đánh giá; **đăng bán** sau khi xác thực SĐT (OTP mô phỏng) |
| Verified Seller | Đã eKYC (upload CCCD – mô phỏng duyệt): được **rút tiền**, tăng hạn mức tin đăng |
| Moderator | Duyệt tin đăng, gỡ tin vi phạm, xử lý báo cáo |
| Admin | Phân xử khiếu nại, duyệt rút tiền, quản lý voucher/flash sale, cấu hình phí, xem Dashboard & Audit log |

### 3.2 Nghiệp vụ Tài khoản
- **BR-01** Email duy nhất, mật khẩu ≥ 8 ký tự gồm chữ hoa, số, ký tự đặc biệt; mã hóa **bcrypt (cost 12)**.
- **BR-02** Khóa tài khoản 15 phút sau **5 lần đăng nhập sai** liên tiếp; ghi `login_logs` (IP, user-agent, kết quả).
- **BR-03** Chưa xác thực SĐT → không được đăng bán. Chưa eKYC → không được rút tiền, tối đa **5 tin đăng đang hoạt động**.
- **BR-04** Người dùng có **≥ 3 khiếu nại thua** trong 30 ngày → tự động gắn cờ "rủi ro", hạn chế đăng bán, Admin xem xét.

### 3.3 Nghiệp vụ Đăng bán (Listing)
- **BR-10** Mỗi tin: tiêu đề (10–120 ký tự), danh mục, thương hiệu, size, chất liệu, **số đo (dài áo/vòng ngực/eo…)**, **Condition Grade** bắt buộc, **≥ 3 ảnh, tối đa 10**, giá bán, giá gốc (tùy chọn), cân nặng (để tính ship), địa chỉ lấy hàng (tọa độ).
- **BR-11** Condition Grade chuẩn hóa:

| Mã | Tên | Mô tả |
|---|---|---|
| NEW_TAG | Mới nguyên tag | Chưa sử dụng, còn tag |
| LIKE_NEW | Như mới | Dùng 1–2 lần, không lỗi |
| GOOD | Tốt | Có dấu hiệu sử dụng nhẹ |
| FAIR | Khá | Có lỗi nhỏ – **bắt buộc mô tả & ảnh lỗi** |
| UPCYCLED | Tái chế/Upcycle | Sản phẩm thiết kế lại từ đồ cũ |

- **BR-12** Luồng trạng thái tin: `DRAFT → PENDING_REVIEW → ACTIVE → RESERVED → SOLD` (hoặc `REJECTED`/`HIDDEN`). Tin chứa từ khóa cấm (hàng giả, hàng cấm) bị chặn tự động.
- **BR-13** **Hàng C2C mặc định số lượng = 1** (đồ cũ là duy nhất); cho phép tối đa 5 nếu cùng mẫu (vd. lô đồ upcycle).
- **BR-14** Giá bán: 10.000đ – 50.000.000đ; nếu có giá gốc thì giá bán ≤ giá gốc (với hàng không phải NEW_TAG).
- **BR-15** Người bán **không được mua/trả giá sản phẩm của chính mình**.
- **BR-16** Không sửa giá khi tin đang `RESERVED`; sửa nội dung quan trọng (ảnh, tình trạng) → quay về `PENDING_REVIEW`.

### 3.4 Thương lượng (Make an Offer) – realtime
- **BR-20** Giá đề nghị ≥ **50% giá niêm yết**; mỗi người mua tối đa **3 lượt offer/sản phẩm/24h**.
- **BR-21** Người bán: Chấp nhận / Từ chối / Trả giá ngược. Offer được chấp nhận có hiệu lực **24h**, chỉ người đề nghị mới mua được với giá đó.
- **BR-22** Chat lọc nội dung: phát hiện SĐT, STK ngân hàng, link Zalo/Facebook → che & cảnh báo "Giao dịch ngoài sàn không được bảo vệ Escrow".

### 3.5 Giỏ hàng & Checkout
- **BR-30** Giỏ hàng chứa sản phẩm nhiều người bán → khi checkout **tách thành nhiều đơn con (sub-order) theo người bán**, mỗi đơn con có **1 bản ghi Escrow riêng**, nhưng thanh toán **1 lần** (1 payment – n orders).
- **BR-31** **Khóa tồn kho (Reservation)**: khi bấm "Thanh toán", sản phẩm chuyển `RESERVED` **15 phút**; dùng transaction + `SELECT … FOR UPDATE` chống **bán trùng (double-selling)**. Hết hạn/thanh toán thất bại → trả về `ACTIVE`.
- **BR-32** Sản phẩm `SOLD/RESERVED` trong giỏ hiển thị "Đã có người mua" và không cho checkout.
- **BR-33** Tổng tiền = Σ(giá SP) + Σ(phí ship từng đơn con) + **phí bảo vệ người mua (Buyer Protection Fee)** − voucher.
  - Phí bảo vệ người mua: **2% giá trị đơn, tối thiểu 3.000đ, tối đa 30.000đ**.
- **BR-34** Voucher: 1 voucher sàn + 1 voucher shop/đơn; kiểm tra điều kiện (min order, hạn, lượt dùng, 1 lần/user). Không áp voucher lên phí bảo vệ.
- **BR-35** Phí ship (thuật toán – xem 3.9) tính theo khoảng cách người bán ↔ người mua & cân nặng.

### 3.6 Thanh toán & Escrow (cốt lõi)
- **BR-40** Kênh thanh toán: VNPay Sandbox, VietQR động (PayOS sandbox), **Ví ReLoop** (số dư từ bán hàng/hoàn tiền). **Không có COD** (vì COD phá vỡ Escrow – cần giải thích trong báo cáo).
- **BR-41** Chỉ cập nhật `PAID_HELD` khi nhận **IPN/Webhook** hợp lệ: kiểm tra **chữ ký HMAC-SHA512 (VNPay)/checksum (PayOS)**, **số tiền khớp** với đơn, **mã giao dịch chưa xử lý (idempotency)**. Return URL chỉ để hiển thị, **không** dùng để cập nhật trạng thái.
- **BR-42** **Sổ cái kép (Double-entry Ledger)**: mọi biến động tiền ghi 2 bút toán (Nợ/Có) giữa các tài khoản: `BUYER_EXTERNAL`, `ESCROW_HOLDING`, `SELLER_WALLET`, `PLATFORM_REVENUE`, `BUYER_WALLET`. Ràng buộc: tổng Nợ = tổng Có; **số dư ESCROW_HOLDING = Σ đơn đang PAID_HELD/SHIPPED/DELIVERED/DISPUTED** (job đối soát hằng đêm).
- **BR-43** SLA người bán: phải **xác nhận & gửi hàng trong 48h** sau `PAID_HELD`, quá hạn → tự hủy, **hoàn 100%** (kể cả phí bảo vệ) về ví/nguồn thanh toán, người bán bị trừ điểm uy tín.
- **BR-44** **Thời gian kiểm hàng 72h** kể từ `DELIVERED`. Người mua: "Đã nhận – hài lòng" → `COMPLETED`; hoặc "Khiếu nại". Hết 72h không phản hồi → **tự động COMPLETED** (cron job).
- **BR-45** Giải ngân: `COMPLETED` → chuyển `ESCROW_HOLDING → SELLER_WALLET` = giá SP + phí ship − **phí hoa hồng sàn 8%** (người bán mới 30 ngày đầu: 5%). Phí bảo vệ + hoa hồng → `PLATFORM_REVENUE`.
- **BR-46** Rút tiền: chỉ Verified Seller, tối thiểu 50.000đ, tối đa 3 lệnh/ngày; Admin duyệt (mô phỏng chuyển khoản); tiền giải ngân mới **giữ thêm 24h** trước khi được rút (chống gian lận).
- **BR-47** Người mua **không thể hủy** sau khi người bán đã gửi hàng (`SHIPPED`); trước đó được hủy → hoàn tiền 100%.

### 3.7 Khiếu nại & Phân xử (Dispute)
- **BR-50** Chỉ mở khiếu nại khi đơn ở `DELIVERED` và còn trong 72h. Lý do: *Không nhận được hàng / Không đúng mô tả / Hàng giả / Hư hỏng / Thiếu phụ kiện*.
- **BR-51** Bắt buộc **≥ 1 ảnh/video bằng chứng**; tiền tiếp tục bị **đóng băng** trong Escrow.
- **BR-52** Người bán có **48h phản hồi** (đồng ý hoàn tiền / đề xuất hoàn 1 phần / phản bác + bằng chứng). Không phản hồi → người mua thắng.
- **BR-53** Admin phân xử trong **SLA 5 ngày**: (a) Hoàn toàn bộ (người mua gửi trả hàng, phí ship trả hàng người bán chịu nếu lỗi người bán), (b) Hoàn một phần, (c) Bác khiếu nại → giải ngân. Mọi quyết định ghi **audit log** + lý do.
- **BR-54** Khiếu nại "Không đúng mô tả" thắng → người bán bị trừ điểm uy tín; ≥ 3 lần → khóa đăng bán.

### 3.8 Đánh giá & Uy tín
- **BR-60** Chỉ đánh giá khi đơn `RELEASED/COMPLETED`, trong 14 ngày, **mỗi đơn 1 lần mỗi chiều** (người mua ↔ người bán). 1–5 sao + nhận xét + ảnh.
- **BR-61** Điểm uy tín người bán = f(điểm sao TB, tỷ lệ giao đúng hạn, tỷ lệ khiếu nại thua, số đơn hoàn thành) → huy hiệu "Người bán tin cậy".

### 3.9 Thuật toán tính phí ship (mô tả trong báo cáo)
```
d = Haversine(lat_seller, lng_seller, lat_buyer, lng_buyer)   // km
w = max(cân nặng thực, (dài*rộng*cao)/6000)                     // kg quy đổi
Nội tỉnh (d ≤ 30km):  15.000 + 2.500 * ceil(max(0, w-0.5)/0.5)
Liên vùng (≤ 300km):  25.000 + 4.000 * ceil(...)
Xa (> 300km):         32.000 + 5.000 * ceil(...)
Đơn ≥ 500.000đ và voucher freeship: trừ tối đa 30.000đ
```

### 3.10 Nghiệp vụ Xanh / Tái chế (điểm khác biệt của đề tài)
- **BR-70** Mỗi giao dịch hoàn tất tính **CO₂ & nước tiết kiệm** theo hệ số danh mục (vd. áo thun 2,1 kg CO₂ / 2.700L nước; quần jeans 33,4 kg CO₂) → hiển thị trên trang SP, hồ sơ, Dashboard (cần trích nguồn hệ số).
- **BR-71** **Điểm Xanh**: mua đồ cũ +1 điểm/10.000đ, bán thành công +20, đánh giá có ảnh +5, giới thiệu bạn thành công +50, check-in tại điểm thu gom (quét QR tại điểm) +30. Đổi voucher: 500 điểm = 20.000đ.
- **BR-72** **Bản đồ điểm thu gom tái chế** (đồ không bán được): danh sách điểm, chỉ đường, mỗi điểm có QR check-in (chống gian lận: 1 lần/ngày/điểm, kiểm tra vị trí GPS ≤ 200m).

---

## 4. Kiến trúc & Công nghệ

### 4.1 Tech stack đề xuất
| Lớp | Công nghệ | Lý do |
|---|---|---|
| Frontend + SSR | **Next.js 14 (App Router) + TypeScript + TailwindCSS + shadcn/ui** | SSR/SSG cho SEO, Metadata API, sitemap tự sinh |
| Backend API | **Node.js + NestJS** (hoặc Express) | Module hóa, Guard RBAC, Validation pipe |
| CSDL | **PostgreSQL** + **Prisma ORM** | Transaction ACID cho Escrow/Ledger, truy vấn tham số hóa chống SQLi |
| Cache/Queue | **Redis** + BullMQ | Khóa reservation, cron job (auto-cancel, auto-complete 72h), rate limit |
| Realtime | **Socket.IO** | Chat, offer, thông báo |
| Lưu ảnh | Cloudinary (free) | Resize, WebP, CDN → điểm Lighthouse |
| Bản đồ | Leaflet + OpenStreetMap + Nominatim | Miễn phí, không cần thẻ |
| Thanh toán | VNPay Sandbox, PayOS (VietQR) | Có sandbox miễn phí |
| PDF/QR | `pdfkit` / `@react-pdf/renderer`, `qrcode` | Biên nhận Escrow có mã xác thực |
| Dashboard | **Apache ECharts** (echarts-for-react) | Geo-map VN, Sankey, cross-filter dễ |
| AI | Python FastAPI microservice (scikit-learn: TF-IDF + cosine; Linear/GBM regression định giá) hoặc Gemini API | Gợi ý & định giá |
| Deploy | Vercel (FE) + Render/Railway (BE) + Neon/Supabase (Postgres) + Upstash (Redis) | Miễn phí |

> [!NOTE]
> Nếu nhóm quen PHP/Laravel hoặc Java Spring hơn, kiến trúc và nghiệp vụ giữ nguyên — chỉ đổi lớp công nghệ. Hãy cho tôi biết để điều chỉnh.

### 4.2 Sơ đồ kiến trúc
```mermaid
flowchart TB
    U["Trình duyệt / Mobile"] --> FE["Next.js SSR - Storefront, Seller Center, Admin"]
    FE -->|REST + JWT| API["NestJS API Gateway"]
    FE <-->|WebSocket| WS["Socket.IO Gateway"]
    API --> DB[("PostgreSQL")]
    API --> R[("Redis - cache, lock, queue")]
    R --> JOB["BullMQ Workers - auto cancel 48h, auto complete 72h, đối soát ledger, email"]
    API --> AI["AI Service FastAPI - gợi ý, định giá"]
    API <-->|IPN chữ ký HMAC| PAY["VNPay / PayOS Sandbox"]
    API --> MAP["Nominatim / OSM"]
    API --> MAIL["Email Service"]
    API --> CDN["Cloudinary"]
    FE -->|/api/track| EVT["Event Tracking Collector"] --> DB
```

### 4.3 Luồng xử lý thanh toán an toàn (sequence – đưa vào báo cáo)
```mermaid
sequenceDiagram
    participant B as Buyer
    participant FE as Next.js
    participant API as API
    participant DB as PostgreSQL
    participant V as VNPay Sandbox
    B->>FE: Bấm Thanh toán
    FE->>API: POST /checkout
    API->>DB: BEGIN, SELECT listing FOR UPDATE, set RESERVED, tạo payment + orders
    API->>API: Ký vnp_SecureHash HMAC-SHA512
    API-->>FE: paymentUrl
    FE->>V: Redirect
    V->>API: IPN callback
    API->>API: Verify chữ ký, so khớp số tiền, kiểm tra idempotency
    API->>DB: payment SUCCESS, orders PAID_HELD, ledger Nợ BUYER_EXTERNAL / Có ESCROW_HOLDING
    API-->>V: RspCode 00
    V->>FE: Return URL
    FE->>B: Trang kết quả + tải PDF Biên nhận ký quỹ có QR
```

---

## 5. Thiết kế CSDL (ERD) (Yêu cầu I.2)

```mermaid
erDiagram
    USERS ||--o{ ADDRESSES : has
    USERS ||--o{ LISTINGS : sells
    USERS ||--o{ ORDERS : buys
    USERS ||--|| WALLETS : owns
    CATEGORIES ||--o{ LISTINGS : groups
    BRANDS ||--o{ LISTINGS : brands
    LISTINGS ||--o{ LISTING_IMAGES : has
    LISTINGS ||--o{ OFFERS : receives
    LISTINGS ||--o{ CART_ITEMS : in
    PAYMENTS ||--|{ ORDERS : covers
    ORDERS ||--|{ ORDER_ITEMS : contains
    ORDERS ||--|| ESCROWS : protected_by
    ORDERS ||--o{ ORDER_STATUS_HISTORY : logs
    ORDERS ||--o| SHIPMENTS : shipped_by
    ORDERS ||--o| DISPUTES : may_have
    DISPUTES ||--o{ DISPUTE_EVIDENCES : has
    ORDERS ||--o{ REVIEWS : rated_by
    ESCROWS ||--o{ LEDGER_ENTRIES : moves
    WALLETS ||--o{ WITHDRAWALS : requests
    VOUCHERS ||--o{ VOUCHER_USAGES : used
    USERS ||--o{ CONVERSATIONS : chats
    CONVERSATIONS ||--o{ MESSAGES : contains
    USERS ||--o{ REFERRALS : invites
    USERS ||--o{ GREEN_POINT_TXNS : earns
    RECYCLE_POINTS ||--o{ GREEN_POINT_TXNS : checkin
    USERS ||--o{ EVENTS : generates
    USERS ||--o{ LOGIN_LOGS : logs
    USERS ||--o{ AUDIT_LOGS : performs
```

**Các bảng then chốt & trường quan trọng**
| Bảng | Trường chính |
|---|---|
| users | id, email, password_hash, phone_verified, kyc_status, role, reputation_score, is_locked, failed_login_count, referral_code, created_at |
| listings | id, seller_id, slug, title, category_id, brand_id, size, material, measurements(JSON), condition_grade, price, original_price, weight_g, lat, lng, province, status, view_count, co2_saved_kg, created_at |
| payments | id, buyer_id, provider, amount, provider_txn_id (UNIQUE), status, raw_payload, signature_valid, created_at |
| orders | id, code, payment_id, buyer_id, seller_id, subtotal, shipping_fee, protection_fee, discount, commission, status, ship_deadline, inspection_deadline, utm_source, utm_campaign |
| escrows | id, order_id, amount_held, status(HELD/RELEASED/REFUNDED/PARTIAL), held_at, released_at |
| ledger_entries | id, escrow_id, txn_group_id, account, debit, credit, created_at |
| disputes | id, order_id, reason, status, seller_response, resolution, refund_amount, resolved_by, sla_deadline |
| events | id, session_id, user_id, event_name, listing_id, page_url, referrer, utm_source/medium/campaign, device_type, ip_hash, created_at |
| login_logs / audit_logs | user_id, ip, user_agent, success, action, entity, before/after(JSON), created_at |

---

## 6. Kế hoạch dữ liệu mô phỏng (Yêu cầu I.2 – tránh "đồ án không đạt")

| Loại dữ liệu | Số lượng mục tiêu | Ghi chú |
|---|---|---|
| Danh mục | 8 cha / 30 con | Áo, Quần, Váy, Giày, Túi, Phụ kiện, Đồ upcycle, Đồ điện tử cũ (tùy chọn) |
| Thương hiệu | 40 | Zara, Uniqlo, H&M, Levi's, Nike, local brand… |
| Người dùng | **300** (60 seller hoạt động) | Phân bố 63 tỉnh, tập trung HCM/HN/ĐN |
| Tin đăng | **400–500** | Ảnh tham khảo từ Kaggle *Fashion Product Images*/ảnh tự chụp |
| Đơn hàng | **800–1.200** trải đều **6 tháng** (07/2026 → 12/2026) | Có mùa vụ: tăng 11.11, 12.12, Black Friday |
| Phân bố trạng thái đơn | RELEASED 70%, CANCELLED 10%, REFUNDED/DISPUTED 6%, đang xử lý 14% | Tạo bài toán giám sát |
| Thanh toán | ~1.300 (gồm ~8% thất bại) | Cho biểu đồ tỷ lệ lỗi thanh toán |
| Events | **60.000–100.000** | Phễu: page_view → product_view → add_to_cart → begin_checkout → purchase |
| UTM | facebook / tiktok / google / email / referral / direct | Mỗi nguồn có CR khác nhau |
| Login logs | ~5.000 (kèm ~3% bất thường: brute-force, IP lạ) | Biểu đồ an toàn |
| Reviews / Disputes | ~600 / ~60 | |

**Cách sinh:** Script seed `Faker (vi_VN)` + quy tắc kịch bản (Python/TS) đảm bảo **tính logic**: thời gian event < thời gian đơn, đơn RELEASED phải có ledger cân bằng, review chỉ có ở đơn hoàn tất… Kèm **dữ liệu thật** từ thao tác demo.
Báo cáo trình bày: ERD, nguồn dữ liệu, bảng thống kê mô tả (số bản ghi, khoảng thời gian, phân bố theo danh mục/trạng thái).

---

## 7. Tích hợp Dịch vụ TMĐT (Yêu cầu I.3 – cần ≥ 3–4, kế hoạch làm 5)

| # | Dịch vụ | Ứng dụng cụ thể trong đề tài | Mức ưu tiên |
|---|---|---|---|
| 1 | **VNPay Sandbox + PayOS VietQR** | Nạp tiền vào Escrow, verify chữ ký IPN, hoàn tiền (refund API sandbox/mô phỏng) | Bắt buộc |
| 2 | **QR Code + Chứng từ điện tử PDF** | (a) PDF **Biên nhận ký quỹ** & hóa đơn có mã `verify_code = HMAC(order_id+amount+time)` + QR → trang `/verify/{code}` để kiểm tra tính xác thực; (b) **QR bàn giao**: người mua quét khi nhận hàng trực tiếp (meet-up) → `DELIVERED`; (c) QR check-in điểm thu gom | Bắt buộc |
| 3 | **Bản đồ & định vị** | Chọn địa chỉ trên bản đồ (geocoding), tính phí ship Haversine, "Đồ cũ gần tôi" (lọc bán kính), bản đồ điểm tái chế, Geo-map Dashboard | Bắt buộc |
| 4 | **Realtime WebSocket** | Chat mua–bán, Make an Offer realtime, thông báo đổi trạng thái Escrow, đếm ngược 72h | Bắt buộc |
| 5 | **AI** | Gợi ý "Sản phẩm tương tự" (TF-IDF trên tiêu đề+brand+danh mục) & "Người xem cũng xem"; **Gợi ý giá** khi đăng tin; (tùy chọn) tự gợi ý danh mục từ ảnh bằng Gemini Vision | Nên có |

---

## 8. An toàn & Bảo mật (Yêu cầu I.3)

| Mối đe dọa | Cơ chế cài đặt | Minh chứng kiểm thử |
|---|---|---|
| Lộ mật khẩu | bcrypt cost 12, không log mật khẩu | Ảnh DB chỉ có hash |
| Phiên đăng nhập | **JWT access 15 phút + refresh token 7 ngày** lưu cookie `HttpOnly; Secure; SameSite=Strict`, refresh rotation, thu hồi khi đổi mật khẩu | Test token hết hạn |
| Phân quyền | RBAC Guard + **kiểm tra quyền sở hữu tài nguyên** (chống IDOR: không xem đơn của người khác) | Test đổi orderId → 403 |
| SQL Injection | Prisma (parameterized), validate DTO (class-validator/zod) | Payload `' OR 1=1--` thất bại |
| XSS | React auto-escape, `DOMPurify` cho mô tả/blog, CSP header (Helmet) | Payload `<script>` bị vô hiệu |
| CSRF | SameSite cookie + **CSRF token double-submit** cho request thay đổi dữ liệu | Form giả mạo bị chặn |
| Brute force / DDoS nhẹ | Rate limit (Redis): login 5/phút/IP, OTP 3/giờ | Log khóa tài khoản |
| Toàn vẹn thanh toán | Verify HMAC-SHA512, so khớp số tiền, idempotency key, ledger kép + đối soát | Test sửa `vnp_Amount` → từ chối |
| Bán trùng | Transaction + row lock + Redis lock | Test 2 user cùng mua 1 SP |
| Upload độc hại | Giới hạn MIME/kích thước, upload qua Cloudinary signed | |
| Gian lận referral/click ảo | Fingerprint thiết bị, giới hạn IP, chỉ thưởng khi đơn đầu tiên RELEASED | Biểu đồ click ảo |
| Truy vết | `audit_logs` cho: đăng nhập, đổi mật khẩu, phân xử khiếu nại, duyệt rút tiền, đổi cấu hình phí | Màn hình Audit log |

---

## 9. Tiếp thị số & Phát triển Traffic (Yêu cầu I.4)

### 9.1 Technical & On-page SEO
- URL thân thiện: `/san-pham/ao-khoac-jean-levis-size-m-12345`, `/danh-muc/ao-khoac`, `/shop/{username}`, `/blog/{slug}`.
- Next.js `generateMetadata`: Meta Title/Description động, **Open Graph** + Twitter Card (ảnh SP).
- `robots.txt` (chặn `/admin`, `/checkout`, `/api`), `sitemap.xml` động (SP ACTIVE, danh mục, blog).
- **JSON-LD**: `Product` + `Offer` (`itemCondition: UsedCondition`), `AggregateRating/Review`, `BreadcrumbList`, `Organization`, `Article` (blog).
- Hiệu năng: `next/image` WebP, lazy-load, SSG/ISR cho danh mục & blog, font tối ưu → mục tiêu **Lighthouse ≥ 90** (Performance/SEO/Best Practices/Accessibility), chụp ảnh kết quả.
- Canonical URL, heading chuẩn H1–H3, alt ảnh.

### 9.2 Công cụ tiếp thị đặc thù (≥ 2 – kế hoạch làm 4)
1. **Landing page chiến dịch + UTM**: `/campaign/thu-6-xanh?utm_source=facebook&utm_medium=cpc&utm_campaign=friday_green` – lưu UTM vào cookie 30 ngày (last-click attribution) → gắn vào đơn.
2. **Voucher & Flash Sale "Thứ 6 Xanh"**: voucher sàn/shop, flash sale có đồng hồ đếm ngược, giới hạn lượt.
3. **Referral có đếm click & chuyển đổi**: link `/r/{code}` → đếm click, đăng ký, đơn đầu tiên → thưởng 50 Điểm Xanh cho cả 2.
4. **Email tự động**: xác nhận đơn, Escrow đã giữ tiền, nhắc người bán gửi hàng, nhắc kiểm hàng trước 24h, **bỏ giỏ hàng sau 2h**.
5. (Bonus) **Gamification Điểm Xanh** + bảng xếp hạng "Chiến binh xanh".

### 9.3 Event Tracking tự xây
- Script client `track(event, props)` → `POST /api/track` (batch, `navigator.sendBeacon`).
- Sự kiện: `page_view, product_view, search, filter_apply, add_to_cart, begin_checkout, add_payment_info, purchase, make_offer, chat_start, referral_click, campaign_view, sign_up, login`.
- Thuộc tính: `session_id, user_id, utm_source/medium/campaign, device_type, referrer, listing_id, value`.
- Song song gắn **GA4** để đối chiếu (tùy chọn).
- Câu hỏi phải trả lời được: **"Nguồn traffic nào tạo ra nhiều đơn/doanh thu nhất?"** → biểu đồ attribution.

---

## 10. Dashboard Tương tác (Yêu cầu I.5)

**Bộ lọc toàn cục:** Khoảng ngày (preset 7/30/90 ngày, tùy chọn), Danh mục, Kênh UTM, Tỉnh/thành, Condition Grade.
**Cross-filter:** bấm 1 cột/miếng/tỉnh → các biểu đồ khác lọc theo. **Drill-down:** Danh mục → Sản phẩm → Danh sách đơn → Chi tiết đơn & timeline Escrow.

### Trang 1 – Tổng quan kinh doanh
| # | Biểu đồ (ECharts) | Ý nghĩa |
|---|---|---|
| KPI cards | GMV, Doanh thu sàn (hoa hồng + phí bảo vệ), **Tiền đang giữ Escrow**, Số đơn, AOV, CO₂ tiết kiệm | Có so sánh % kỳ trước |
| 1 | **Time-series** GMV & doanh thu sàn (line + bar, dataZoom) | Xu hướng, mùa vụ |
| 2 | **Geo-map Choropleth Việt Nam** đơn hàng theo tỉnh | Click tỉnh → cross-filter |
| 3 | **Treemap/Sunburst** danh mục → danh mục con | Drill-down |
| 4 | **Phễu chuyển đổi** (funnel) từ events | Điểm rơi rớt |
| 5 | **Bar ngang/Stacked** Kênh UTM: sessions, đơn, doanh thu, CR | Attribution |

### Trang 2 – Giám sát Escrow & Khiếu nại (đặc thù đề tài)
| # | Biểu đồ | Ý nghĩa |
|---|---|---|
| 6 | **Sankey** dòng trạng thái đơn (PAID_HELD → SHIPPED → DELIVERED → COMPLETED/DISPUTED → REFUNDED) | Đơn đi lệch luồng ở đâu |
| 7 | **Stacked area** số dư Escrow: HELD / RELEASED / REFUNDED theo ngày | Thanh khoản, rủi ro |
| 8 | **Boxplot/Histogram** thời gian từ PAID → RELEASED, thời gian gửi hàng | Đo SLA |
| 9 | **Scatter** người bán: số đơn vs tỷ lệ khiếu nại (bubble = GMV) | Phát hiện seller rủi ro → click xem chi tiết |

### Trang 3 – An toàn vận hành
| # | Biểu đồ | Ý nghĩa |
|---|---|---|
| 10 | **Gauge + line** tỷ lệ lỗi thanh toán, lỗi chữ ký IPN | Cảnh báo > 5% |
| 11 | **Heatmap** đăng nhập thất bại theo giờ × ngày; bảng IP nghi vấn | Brute-force |
| 12 | Line **tỷ lệ hủy đơn bất thường** (ngưỡng mean + 2σ) | Bom hàng/gian lận |
| 13 | Bảng **click ảo referral** (nhiều click/IP, CR = 0) | Gian lận affiliate |

Tooltip đa chiều (giá trị, % thay đổi, số đơn, AOV), Export CSV. API dashboard dùng SQL tổng hợp (`GROUP BY date_trunc`) + cache Redis 5 phút.

---

## 11. Kế hoạch thiết kế giao diện Web (UI/UX)

### 11.1 Design System
| Thành phần | Quy định |
|---|---|
| Phong cách | Tối giản, "eco-friendly", nhiều khoảng trắng, ảnh SP là trung tâm (kiểu Vinted/Depop) |
| Màu chủ đạo | Xanh rêu `#2F6B4F` (Primary – tin cậy, xanh), Kem `#F7F3EA` (nền), Cam đất `#E07A3F` (CTA/Flash sale), Xám than `#1F2933` (chữ), Đỏ `#D64545` (lỗi/khiếu nại), Xanh dương `#2B6CB0` (Escrow/bảo vệ) |
| Typography | **Be Vietnam Pro** (hỗ trợ tiếng Việt tốt): H1 32/40, H2 24, body 16, caption 13 |
| Grid & Breakpoint | Mobile-first: 360 / 768 / 1024 / 1280px; lưới SP 2 cột (mobile) → 3 → 4–5 cột |
| Component | Button, Badge tình trạng (màu theo grade), Card SP, **Escrow Timeline Stepper**, Countdown, Rating, Modal Offer, Chat drawer, Toast |
| Biểu tượng tin cậy | Huy hiệu "🛡️ Được bảo vệ bởi ReLoop Escrow" xuất hiện ở trang SP, checkout, đơn hàng |
| Accessibility | Tương phản ≥ 4.5:1, focus state, aria-label, alt ảnh |

### 11.2 Sitemap
```mermaid
flowchart TD
    Home["Trang chủ"] --> Cat["Danh mục / Tìm kiếm"]
    Home --> Near["Đồ cũ gần tôi - bản đồ"]
    Home --> Camp["Landing chiến dịch UTM"]
    Home --> Blog["Blog Sống xanh"]
    Home --> Recycle["Bản đồ điểm tái chế"]
    Cat --> PDP["Chi tiết sản phẩm"]
    PDP --> Shop["Trang shop người bán"]
    PDP --> Cart["Giỏ hàng"]
    Cart --> Checkout["Checkout"]
    Checkout --> PayResult["Kết quả thanh toán + PDF"]
    Home --> Account["Tài khoản của tôi"]
    Account --> MyOrders["Đơn mua + Escrow timeline"]
    Account --> Wallet["Ví & Điểm Xanh"]
    Account --> Chat["Tin nhắn & Offer"]
    Account --> SellerCenter["Kênh người bán"]
    SellerCenter --> NewListing["Đăng tin + AI định giá"]
    SellerCenter --> SellerOrders["Đơn bán"]
    SellerCenter --> SellerStats["Thống kê shop"]
    Admin["Admin Portal"] --> Dash["Dashboard BI"]
    Admin --> Moderation["Duyệt tin"]
    Admin --> Disputes["Phân xử khiếu nại"]
    Admin --> Withdraw["Duyệt rút tiền"]
    Admin --> Mkt["Voucher, Flash sale, Campaign"]
    Admin --> Logs["Audit & Login logs"]
```

### 11.3 Danh sách màn hình & nội dung (wireframe mô tả)

**A. Storefront (Khách/Người mua)**
| Màn hình | Thành phần chính |
|---|---|
| **Trang chủ** | Header (logo, ô tìm kiếm, icon chat/giỏ/thông báo, nút "Đăng bán"); Hero banner chiến dịch; dải "Cam kết Escrow 3 bước"; Flash sale countdown; danh mục icon; "Gợi ý cho bạn" (AI); "Gần bạn"; bộ đếm "Cộng đồng đã tiết kiệm X kg CO₂"; Blog nổi bật; Footer (chính sách Escrow, đổi trả, liên hệ) |
| **Danh sách/Tìm kiếm** | Sidebar lọc đa tiêu chí: danh mục, giá (slider), **size, tình trạng, thương hiệu, màu, chất liệu**, khu vực/bán kính, chỉ người bán đã xác thực, freeship; sắp xếp (mới nhất, giá, phổ biến, gần nhất); chip filter đang áp; phân trang/infinite scroll; mobile: bottom-sheet filter |
| **Chi tiết sản phẩm (PDP)** | Gallery ảnh (zoom, swipe), tiêu đề, giá + giá gốc (% tiết kiệm), **badge tình trạng + giải thích**, size & bảng số đo, mô tả, ảnh lỗi (nếu có), CO₂ tiết kiệm, ước tính phí ship theo địa chỉ, nút **Mua ngay / Thêm giỏ / Trả giá / Chat**, khung Escrow protection, thẻ người bán (uy tín, % giao đúng hạn, đánh giá), SP tương tự, breadcrumb, nút chia sẻ |
| **Giỏ hàng** | Nhóm theo người bán, cảnh báo SP đã bán, voucher shop, tạm tính |
| **Checkout** (1 trang, 3 khối) | ① Địa chỉ (chọn trên bản đồ) ② Tóm tắt từng đơn con + phí ship + voucher sàn ③ Thanh toán (VNPay/VietQR/Ví) + **phí bảo vệ người mua** + checkbox điều khoản Escrow; đồng hồ giữ hàng 15:00 |
| **Kết quả thanh toán** | Trạng thái, mã đơn, "Tiền của bạn đang được ReLoop giữ an toàn", tải **PDF biên nhận có QR** |
| **Chi tiết đơn mua** | **Escrow Timeline Stepper** (Đã thanh toán → Người bán gửi → Đã giao → Kiểm hàng [đếm ngược 72h] → Hoàn tất), mã vận đơn, nút **Xác nhận đã nhận / Khiếu nại**, form khiếu nại (lý do, upload bằng chứng), chat với người bán, đánh giá |
| **Tin nhắn & Offer** | Danh sách hội thoại, khung chat realtime, thẻ offer (Chấp nhận/Từ chối/Trả giá), cảnh báo giao dịch ngoài sàn |
| **Ví & Điểm Xanh** | Số dư khả dụng / đang chờ, lịch sử giao dịch ledger, rút tiền; điểm xanh, đổi voucher, link referral + thống kê |
| **Đồ cũ gần tôi / Điểm tái chế** | Bản đồ Leaflet + cluster marker, danh sách bên cạnh, bán kính 1–20km |
| **Blog / Landing chiến dịch** | Bài chuẩn SEO, CTA tới danh mục; landing có countdown, voucher nhận nhanh |
| **Auth** | Đăng ký (referral code), đăng nhập, quên mật khẩu, OTP SĐT mô phỏng |

**B. Kênh người bán (Seller Center)**
| Màn hình | Thành phần |
|---|---|
| Đăng tin | Wizard 4 bước: Ảnh (kéo-thả, ≥3) → Thông tin (danh mục, brand, size, số đo, tình trạng) → **Giá (AI gợi ý khoảng giá + phí sàn dự kiến + số tiền thực nhận)** → Giao hàng (cân nặng, địa chỉ lấy) |
| Quản lý tin | Tab theo trạng thái, sửa/ẩn, lý do bị từ chối |
| Đơn bán | Hạn gửi hàng (đếm ngược 48h), nhập mã vận đơn, in phiếu gửi có QR, phản hồi khiếu nại |
| Thống kê shop | Doanh thu, lượt xem, tỷ lệ chuyển đổi, đánh giá |

**C. Admin Portal**
Dashboard BI (3 trang ở Mục 10) · Duyệt tin (hàng đợi, duyệt/từ chối có lý do) · **Phân xử khiếu nại** (2 cột bằng chứng người mua/người bán, timeline, chat log, nút quyết định + số tiền hoàn) · Duyệt rút tiền · Quản lý người dùng/KYC · Voucher/Flash sale/Campaign UTM builder · Danh mục/Thương hiệu · Cấu hình phí · Audit & Login logs · Đối soát ledger.

### 11.4 Responsive
- Mobile: bottom navigation (Trang chủ, Tìm kiếm, **Đăng bán (+)**, Tin nhắn, Tôi), filter dạng bottom-sheet, sticky nút "Mua ngay" ở PDP.
- Admin dashboard: lưới biểu đồ 1 cột trên mobile, 2–3 cột desktop.

---

## 12. Danh sách API chính (REST)
| Nhóm | Endpoint |
|---|---|
| Auth | `POST /auth/register, /auth/login, /auth/refresh, /auth/logout, /auth/otp` |
| Listing | `GET /listings?q&category&size&condition&brand&minPrice&maxPrice&lat&lng&radius&sort`, `GET /listings/:slug`, `POST/PATCH /listings`, `POST /listings/price-suggest` |
| Offer/Chat | `POST /offers`, `PATCH /offers/:id` (accept/reject/counter), WS `chat:message`, `offer:update`, `order:status` |
| Cart/Checkout | `GET/POST/DELETE /cart`, `POST /checkout/quote` (ship + phí + voucher), `POST /checkout` |
| Payment | `GET /payments/vnpay/ipn`, `GET /payments/vnpay/return`, `POST /payments/payos/webhook` |
| Order/Escrow | `GET /orders/:id`, `POST /orders/:id/ship`, `/confirm-received`, `/cancel`, `GET /orders/:id/receipt.pdf`, `GET /verify/:code` |
| Dispute | `POST /disputes`, `POST /disputes/:id/respond`, `POST /admin/disputes/:id/resolve` |
| Wallet | `GET /wallet`, `POST /wallet/withdraw`, `POST /admin/withdrawals/:id/approve` |
| Marketing | `GET /r/:code`, `POST /vouchers/apply`, `GET /campaigns/:slug` |
| Tracking | `POST /track` (batch) |
| Dashboard | `GET /admin/analytics/overview, /revenue-series, /geo, /funnel, /utm, /escrow-flow, /security` (đều nhận filter chung) |

---

## 13. Lộ trình triển khai (12 tuần – điều chỉnh theo deadline của nhóm)

| Tuần | Hạng mục | Đầu ra |
|---|---|---|
| 1 | Phân tích nghiệp vụ, chốt BR, use case, ERD, wireframe (Figma) | Tài liệu chương 1–3 bản nháp |
| 2 | Khởi tạo repo, CI, DB schema Prisma, Auth + RBAC + bảo mật nền | Đăng ký/đăng nhập JWT |
| 3 | Listing (CRUD, upload ảnh, duyệt tin), danh mục, tìm kiếm & lọc | Storefront cơ bản |
| 4 | PDP, giỏ hàng, checkout quote, phí ship + bản đồ | Checkout UI |
| 5 | **VNPay/PayOS + Escrow + Ledger + reservation** | Thanh toán end-to-end |
| 6 | Vòng đời đơn, cron 48h/72h, giao hàng, QR, PDF biên nhận/verify | Escrow hoàn chỉnh |
| 7 | Dispute + phân xử, ví, rút tiền, đánh giá, uy tín | Hậu mãi |
| 8 | Socket.IO chat/offer/thông báo, AI gợi ý & định giá | Dịch vụ thông minh |
| 9 | SEO kỹ thuật, blog, landing UTM, voucher/flash sale, referral, email, điểm xanh, event tracking | Tiếp thị số |
| 10 | Seed dữ liệu 6 tháng + Dashboard 3 trang (cross-filter, drill-down) | BI |
| 11 | Kiểm thử chức năng/bảo mật/hiệu năng, Lighthouse, deploy | Bảng đánh giá |
| 12 | Hoàn thiện báo cáo ≥ 40 trang (IEEE), quay video demo HD, tập dượt | Nộp & bảo vệ |

**Phân công gợi ý (nhóm 4 người):** (1) Backend Escrow/Payment/Ledger/Security · (2) Frontend Storefront + Seller Center + Responsive · (3) Realtime/AI/Maps/QR-PDF · (4) Dữ liệu seed + Tracking + Dashboard + SEO/Marketing + tổng hợp báo cáo.

---

## 14. Kiểm thử, Demo & Đánh giá (Yêu cầu I.7)

### 14.1 Kịch bản demo đầu–cuối (bám sát đề)
1. Mở link `…/campaign/thu-6-xanh?utm_source=tiktok&utm_campaign=friday_green` (landing UTM).
2. Tìm "áo khoác jean", lọc size M, tình trạng LIKE_NEW, bán kính 10km → xem PDP, chat & **trả giá** realtime, người bán chấp nhận.
3. Thêm giỏ (2 SP của 2 người bán) → áp **voucher Thứ 6 Xanh** → thấy phí ship tính theo bản đồ + phí bảo vệ.
4. Thanh toán **VNPay Sandbox** → đơn `PAID_HELD`, tải **PDF biên nhận ký quỹ** → quét QR xác thực.
5. Chuyển tài khoản người bán: nhập mã vận đơn → `SHIPPED` → mô phỏng giao → `DELIVERED` (thông báo realtime).
6. Người mua: 1 đơn **xác nhận** → giải ngân (xem ledger, ví người bán trừ 8%); 1 đơn **khiếu nại** → Admin phân xử hoàn tiền.
7. Mở **Admin Dashboard**: đơn mới xuất hiện, lọc kênh = tiktok, click tỉnh HCM trên bản đồ (cross-filter), drill-down tới đơn vừa tạo; xem trang an toàn (lỗi thanh toán, login bất thường).
8. Dự phòng: video demo HD có phụ đề.

### 14.2 Bảng đánh giá thực nghiệm (mẫu)
| Hạng mục | Chỉ số / Ca kiểm thử | Mục tiêu |
|---|---|---|
| SEO | Lighthouse SEO / Performance / Accessibility / Best Practices (Home, PDP, Category) | ≥ 90 / ≥ 80 / ≥ 90 / ≥ 90 |
| Bảo mật | SQLi, XSS, CSRF, IDOR, brute-force, sửa số tiền IPN, replay IPN, double-selling | 8/8 chặn được |
| Escrow | Auto-cancel 48h, auto-complete 72h, ledger cân bằng sau 1.000 đơn | 100% đúng |
| Hiệu năng | p95 API listing < 300ms, checkout < 800ms; load test k6 100 VU | Đạt |
| Realtime | Độ trễ tin nhắn < 500ms | Đạt |
| Kinh doanh | Kênh có CR cao nhất, danh mục GMV cao nhất, tỷ lệ tranh chấp, thời gian giải ngân TB | Nhận xét & đề xuất |

---

## 15. Đối chiếu yêu cầu đề ↔ Kế hoạch

| Yêu cầu trong file | Đáp ứng tại |
|---|---|
| I.1 Mô hình, chuỗi giá trị, bảng định nghĩa | Mục 1, 2 |
| I.2 Dữ liệu nghiệp vụ (≥50–100 SP, ≥200–500 giao dịch, 3–6 tháng) + log hành vi + ERD + thống kê | Mục 5, 6 (500 SP, ~1.000 đơn, 6 tháng, 60k+ events) |
| I.3 Nghiệp vụ TMĐT đầy đủ + Responsive | Mục 3, 11 |
| I.3 ≥ 3–4 dịch vụ hỗ trợ | Mục 7 (5 dịch vụ) |
| I.3 Bảo mật | Mục 8 |
| I.4 SEO kỹ thuật + Lighthouse | Mục 9.1 |
| I.4 ≥ 2 công cụ tiếp thị | Mục 9.2 (4–5 công cụ) |
| I.4 Tracking nguồn traffic ra đơn | Mục 9.3, Dashboard biểu đồ 5 |
| I.5 Dashboard ≥ 4–5 biểu đồ, lọc động, cross-filter/drill-down, tooltip, giám sát an toàn | Mục 10 (13 biểu đồ, 3 trang) |
| I.6 Báo cáo 8 chương, ≥ 40 trang, sơ đồ kiến trúc/luồng dữ liệu, thuật toán cốt lõi, IEEE | Mục 4.2, 4.3, 3.9, 16 |
| I.7 Demo đầu–cuối + video + bảng đánh giá | Mục 14 |

## 16. Khung báo cáo 8 chương (dự kiến số trang)
1. **Giới thiệu đề tài** (4 tr): bối cảnh thời trang nhanh & re-commerce, vấn đề niềm tin C2C, mục tiêu, phạm vi.
2. **Tổng quan lý thuyết** (6 tr): mô hình C2C, Re-commerce & kinh tế tuần hoàn, Escrow, cổng thanh toán, SEO, tiếp thị số, BI; khảo sát Vinted, Depop, Chợ Tốt, Shopee (Shopee Guarantee là một dạng escrow).
3. **Phân tích & Thiết kế** (10 tr): use case, BR, state machine, ERD, kiến trúc, sequence thanh toán, wireframe.
4. **Xây dựng hệ thống & Tích hợp dịch vụ** (8 tr): ảnh giao diện, thuật toán ship, verify chữ ký, ledger, AI, bảo mật.
5. **Tiếp thị số & Traffic** (5 tr): SEO, Lighthouse, UTM, voucher, referral, tracking.
6. **Dashboard** (5 tr): thiết kế biểu đồ, tương tác, insight.
7. **Kiểm thử, Đánh giá & Demo** (4 tr): bảng test, kết quả, hạn chế & hướng phát triển.
8. **Tài liệu tham khảo (IEEE)**: tài liệu VNPay/PayOS, Google Search Central, OWASP Top 10, schema.org, ECharts, nghiên cứu về re-commerce & tác động môi trường thời trang.
