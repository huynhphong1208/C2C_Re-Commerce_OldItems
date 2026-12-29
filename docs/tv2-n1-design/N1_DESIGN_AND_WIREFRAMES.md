# TV2 – Ngày 1: Design System, Wireframes & Nguồn Dữ Liệu Danh Mục

Tài liệu này chốt các đầu việc offline buổi sáng Ngày 1 của **TV2** theo [TV2_CATALOG_ENGAGEMENT.md](../plans/TV2_CATALOG_ENGAGEMENT.md).

---

## 1. Design Tokens (ReLoop)

### 1.1 Bảng màu
| Token | Hex | Mục đích sử dụng |
|---|---|---|
| `primary` | `#2F6B4F` | Xanh rêu – thương hiệu, nút chính, icon eco, trạng thái tích cực |
| `primary-hover` | `#25563F` | Hover/active của nút chính |
| `background` | `#F7F3EA` | Nền kem dịu mắt kiểu eco/secondhand |
| `surface` | `#FFFFFF` | Card sản phẩm, modal, sidebar, header |
| `cta` | `#E07A3F` | Cam đất – Flash sale, nút **Đăng bán**, huy hiệu giảm giá |
| `text` | `#1F2933` | Xám than – chữ chính (đảm bảo contrast ≥ 4.5:1) |
| `text-muted` | `#52606D` | Chữ phụ, mô tả, metadata |
| `border` | `#E4DFD3` | Viền card, divider hài hòa nền kem |
| `destructive` | `#D64545` | Đỏ – lỗi, từ chối tin, khiếu nại |
| `escrow` | `#2B6CB0` | Xanh dương – huy hiệu **ReLoop Escrow**, bảo vệ người mua |

### 1.2 Typography, Radius & Shadow
- **Font:** `Be Vietnam Pro` (`next/font/google`, weights `400, 500, 600, 700`, subset `vietnamese, latin`)
- **Scale:**
  - H1: `32px / 40px` (`font-bold`)
  - H2: `24px / 32px` (`font-semibold`)
  - H3: `18px / 26px` (`font-semibold`)
  - Body: `15px–16px / 24px` (`font-normal`)
  - Caption / Meta: `12px–13px / 18px`
- **Border radius:** `12px` (`rounded-xl`) cho card, modal, input, button lớn; `8px` (`rounded-lg`) cho nút nhỏ/chip.
- **Shadow:** nhẹ, sạch
  - `--shadow-card`: `0 1px 3px rgba(31, 41, 51, 0.06), 0 1px 2px rgba(31, 41, 51, 0.04)`
  - `--shadow-card-hover`: `0 8px 20px rgba(47, 107, 79, 0.10)`

### 1.3 Màu badge `ConditionGrade` (BR-11)
| Mã | Nhãn | Màu nền | Màu chữ |
|---|---|---|---|
| `NEW_TAG` | Mới nguyên tag | `#E6F4EC` | `#1E6B42` |
| `LIKE_NEW` | Như mới | `#EBF5FF` | `#1D4ED8` |
| `GOOD` | Tốt | `#FEF7E6` | `#9A6700` |
| `FAIR` | Khá (có lỗi nhỏ) | `#FCEAEA` | `#B42318` |
| `UPCYCLED` | Tái chế / Upcycle | `#EFEAFF` | `#5B21B6` |

### 1.4 Breakpoint & Grid
- Mobile: `360px` → lưới sản phẩm **2 cột**
- Tablet: `768px` → **3 cột**
- Desktop: `1024px–1280px+` → **4–5 cột**

---

## 2. Wireframe 5 màn hình chính

### 2.1 Trang chủ (`/`)
```
+------------------------------------------------------------------+
| Header: [ReLoop Logo]  [Tìm kiếm áo khoác jean, Uniqlo...]  [Msg][Bell][Cart][+ Đăng bán][Avatar] |
+------------------------------------------------------------------+
| Hero Banner: "Mua bán đồ cũ an tâm – Tiền giữ hộ, hàng đúng mô tả"|
|   [Khám phá ngay]   [Đăng bán miễn phí]      (Ảnh/minh họa eco)  |
+------------------------------------------------------------------+
| Dải Escrow 3 bước:                                               |
|  1. Thanh toán vào Escrow  →  2. Nhận & kiểm hàng 72h  →  3. Giải ngân |
+------------------------------------------------------------------+
| Danh mục nổi bật (8 icon tròn/bo góc cuộn ngang trên mobile):    |
|  [Áo] [Quần] [Váy & Đầm] [Áo khoác] [Giày] [Túi xách] [Phụ kiện] [Upcycle] |
+------------------------------------------------------------------+
| (Slot FlashSaleStrip – TV3 gắn ở N2)                             |
+------------------------------------------------------------------+
| Mới đăng  [Xem tất cả →]                                         |
| [ListingCard] [ListingCard] [ListingCard] [ListingCard]          |
| [ListingCard] [ListingCard] [ListingCard] [ListingCard]          |
+------------------------------------------------------------------+
| Bộ đếm tác động xanh: "Cộng đồng đã tiết kiệm X kg CO₂"         |
+------------------------------------------------------------------+
| Footer: Về ReLoop | Chính sách Escrow | Đổi trả | Blog | Liên hệ |
+------------------------------------------------------------------+
| (MobileBottomNav: Trang chủ | Tìm | + Đăng bán | Tin nhắn | Tôi) |
+------------------------------------------------------------------+
```

### 2.2 Danh sách / Tìm kiếm (`/tim-kiem`, `/danh-muc/[slug]`)
```
Breadcrumb: Trang chủ / Danh mục / Áo khoác
+-------------------+----------------------------------------------+
| Sidebar lọc       | "128 sản phẩm"      [Sắp xếp: Mới nhất v]    |
| - Danh mục        | Chip đang áp: [Size M x] [Như mới x] [Xóa tất cả] |
| - Khoảng giá      +----------------------------------------------+
| - Size (chips)    | [Card] [Card] [Card] [Card]                  |
| - Tình trạng      | [Card] [Card] [Card] [Card]                  |
| - Thương hiệu     | [Card] [Card] [Card] [Card]                  |
| - Tỉnh/Thành      |                                              |
| - [x] Đã xác thực |            [< 1  2  3 ... >]                 |
+-------------------+----------------------------------------------+
(Mobile: nút "Bộ lọc" mở Sheet từ dưới lên)
```

### 2.3 Chi tiết sản phẩm (PDP – `/san-pham/[slug]`)
```
Breadcrumb: Trang chủ / Áo khoác / Áo khoác jean Levi's size M
+-----------------------------+------------------------------------+
| Gallery (4:5 + zoom)        | Tiêu đề sản phẩm                   |
| [Ảnh chính]                 | Giá bán  [Giá gốc gạch] [-45%]     |
| [t1][t2][t3 (Lỗi)][t4]      | [Badge LIKE_NEW + tooltip]         |
|                             | Size: M | Màu: Xanh | Chất liệu    |
|                             | Bảng số đo (Dài/Ngực/Vai/Eo)       |
|                             | Khối Xanh: Tiết kiệm 33.4 kg CO₂   |
|                             | [EscrowBadge – TV1]                |
|                             | [Mua ngay] [Thêm giỏ]              |
|                             | [Trả giá (Offer)] [Chat người bán] |
|                             | Ước tính phí ship (N2/N3)          |
|                             | Thẻ Seller (Uy tín, % đúng hạn)    |
+-----------------------------+------------------------------------+
| Mô tả chi tiết & ghi chú lỗi (nếu FAIR)                          |
| Sản phẩm tương tự (N4) | Người xem cũng xem (N4)                 |
+------------------------------------------------------------------+
(Mobile: thanh sticky dưới đáy với nút [Chat] [Mua ngay])
```

### 2.4 Đăng tin – Wizard 4 bước (`/kenh-nguoi-ban/dang-tin`)
```
Stepper: (1) Ảnh  →  (2) Thông tin  →  (3) Giá & AI  →  (4) Giao hàng
-----------------------------------------------------------------------
Bước 1: Kéo-thả ảnh (3–10 ảnh), sắp xếp thứ tự, gắn nhãn "Ảnh lỗi"
Bước 2: Tiêu đề (10–120 ký tự), Danh mục, Thương hiệu, Size, Màu,
        Chất liệu, Bảng số đo, Condition Grade, defectNote (nếu FAIR)
Bước 3: Giá bán (10k–50tr), Giá gốc, [Khối AI gợi ý giá N4],
        Tính tự động: "Phí sàn 8% → Bạn thực nhận: X đ"
Bước 4: Cân nặng (g), Địa chỉ lấy hàng (MapPicker N3)
[Lưu nháp]                                          [Gửi duyệt tin]
```

### 2.5 Kênh người bán (`/kenh-nguoi-ban/tin-dang`)
```
SellerSidebar  |  Tabs: Tất cả | Nháp | Chờ duyệt | Đang bán | Đã giữ | Đã bán | Bị từ chối
               |  [+ Đăng tin mới]
               |  Danh sách tin (ảnh nhỏ, tiêu đề, giá, trạng thái, lượt xem,
               |  lý do từ chối nếu có, nút [Sửa] [Ẩn])
```

---

## 3. Nguồn trích dẫn hệ số CO₂ & Nước (`catalog.ts`)

Các giá trị `co2PerItemKg` và `waterPerItemL` trong `apps/api/prisma/seed/fixtures/catalog.ts` được tham chiếu từ các báo cáo vòng đời sản phẩm dệt may (LCA) công khai (ước tính cho **1 sản phẩm sản xuất mới được thay thế bằng đồ cũ**):

1. **WRAP (Waste & Resources Action Programme, UK):** *Valuing Our Clothes: the cost of UK fashion* — ước tính dấu chân carbon và nước của quần áo trong suốt vòng đời (áo thun, quần jeans, áo khoác, váy).  
   URL: https://wrap.org.uk/resources/report/valuing-our-clothes-cost-uk-fashion
2. **Levi Strauss & Co. (2015):** *The Life Cycle of a Jean* — 1 chiếc quần jeans Levi's 501 tiêu thụ khoảng **33,4 kg CO₂e** và **~3.781 lít nước** trong toàn vòng đời (dùng cho con số 33.4 kg CO₂ ở `KE_HOACH_DO_AN.md`).  
   URL: https://www.levistrauss.com/wp-content/uploads/2015/03/Full-LCA-Results-Deck-FINAL.pdf
3. **Ellen MacArthur Foundation:** *A New Textiles Economy: Redesigning fashion’s future* — dữ liệu tham chiếu về phát thải ngành thời trang và lợi ích kinh tế tuần hoàn khi kéo dài tuổi thọ sản phẩm.  
   URL: https://www.ellenmacarthurfoundation.org/a-new-textiles-economy
4. **UNEP (United Nations Environment Programme):** số liệu tổng quan về lượng nước tiêu thụ sản xuất **1 chiếc áo thun cotton ~2.700 lít nước** và dấu chân carbon trung bình ngành may mặc.  
   URL: https://www.unep.org/news-and-stories/story/environmental-costs-fast-fashion

> Ghi chú học thuật: Với danh mục phụ kiện nhỏ, túi xách, giày và đồ upcycle không có con số cố định duy nhất, hệ số trong fixtures là mức **ước tính bảo thủ** theo nhóm vật liệu tương đương; cần ghi rõ giả định này trong báo cáo Chương 2 / Chương 4.

---

## 4. Quy trình gom ảnh & xuất `image-pool.json` (gửi TV3)

1. Tải bộ ảnh mẫu từ Kaggle *Fashion Product Images (Small)* hoặc tuyển chọn ảnh CC0/miễn phí từ Unsplash (mỗi danh mục 5–10 ảnh, tổng 150–300 ảnh).
2. Tổ chức thư mục Cloudinary theo slug danh mục cha/con: `reloop/catalog/<category-slug>/...`
3. Dùng định dạng mẫu tại `apps/api/prisma/seed/fixtures/image-pool.example.json` để xuất `image-pool.json` và gửi TV3 trước cuối N1.

---

## 5. Checklist cần làm tiếp khi TV1 push repo (`develop`)

- [ ] `git fetch origin && git rebase origin/develop` (hoặc `origin/dev`)
- [ ] Cài đặt toàn bộ component **shadcn/ui** một lần trong `apps/web`:
  ```bash
  npx shadcn@latest init
  npx shadcn@latest add button input textarea select checkbox radio-group switch slider label form card badge dialog sheet drawer dropdown-menu popover tooltip tabs table pagination skeleton sonner avatar separator scroll-area command calendar accordion breadcrumb carousel progress alert
  ```
- [ ] Cài packages bổ sung:
  - `apps/web`: `lucide-react`
  - `apps/api`: `multer`, `@types/multer`, `cloudinary`, `streamifier` (hoặc `Buffer` upload_stream), `class-validator`, `class-transformer`
- [ ] Kiểm tra tên các decorator/guard/contract của TV1 (`@Public`, `@Roles`, `@CurrentUser`) khớp import trong `catalog`, `uploads`, `listings` controllers.
- [ ] Push nhánh `tv2/n1-design-listing` và mở PR vào `develop` (giữa ngày cho UI dùng chung, 21:00 cho backend N1).
