# Thống kê mô tả dữ liệu mô phỏng ReLoop (Seed=42)

- **Khoảng thời gian:** 01/07/2026 → 30/12/2026 (6 tháng)
- **Đơn vị hành chính:** 34 tỉnh/thành mới (Nghị quyết 202/2025/QH15)
- **Kiểm tra toàn vẹn:**
  - Nhóm bút toán sổ cái cân bằng: **1963/1963** (0 nhóm lệch)
  - Số dư `ESCROW_HOLDING`: **28.916.407đ** (khớp 100% Σ Escrow HELD)
  - Listing `SOLD` thiếu đơn hàng: **0**
  - Event `purchase`: **1019** / **1100** đơn hàng

## 1. Tổng số bản ghi theo bảng

| Bảng | Số bản ghi |
|---|---:|
| `User` | 300 |
| `Category` | 38 |
| `Brand` | 40 |
| `Listing` | 1.480 |
| `RecyclePoint` | 28 |
| `Campaign` | 6 |
| `Voucher` | 15 |
| `Payment` | 851 |
| `Order` | 1.100 |
| `Escrow` | 1.019 |
| `LedgerEntry` | 5.093 |
| `Dispute` | 42 |
| `Review` | 703 |
| `Withdrawal` | 40 |
| `Event` | 80.000 |
| `LoginLog` | 6.000 |
| `ReferralClick` | 1.500 |
| `Referral` | 85 |
| `BlogPost` | 8 |

## 2. Phân bố đơn hàng theo trạng thái

| Trạng thái | Số đơn | GMV (VND) | Tổng thanh toán (VND) |
|---|---:|---:|---:|
| `CANCELLED_REFUNDED` | 36 | 12.067.000 | 13.251.103 |
| `DELIVERED` | 21 | 6.624.000 | 7.274.297 |
| `DISPUTED` | 3 | 846.000 | 948.228 |
| `PARTIAL_REFUND` | 14 | 4.253.000 | 4.790.112 |
| `SHIPPED` | 26 | 9.557.000 | 10.361.915 |
| `PAID_HELD` | 25 | 9.480.000 | 10.331.967 |
| `CANCELLED` | 81 | 28.601.000 | 31.104.500 |
| `REFUNDED` | 25 | 8.373.000 | 9.105.557 |
| `RELEASED` | 869 | 302.214.000 | 330.003.281 |

## 3. Top 10 tỉnh/thành mới theo số đơn

| Tỉnh / Thành phố | Số đơn | GMV (VND) |
|---|---:|---:|
| TP. Hồ Chí Minh | 359 | 123.330.000 |
| Hà Nội | 198 | 75.480.000 |
| Đà Nẵng | 65 | 22.604.000 |
| Hải Phòng | 43 | 14.836.000 |
| Phú Thọ | 42 | 12.150.000 |
| Lâm Đồng | 33 | 8.928.000 |
| An Giang | 32 | 13.672.000 |
| Đồng Nai | 30 | 11.079.000 |
| Huế | 30 | 9.278.000 |
| Cần Thơ | 29 | 11.393.000 |

## 4. Hiệu quả theo nguồn UTM

| Nguồn UTM | Page Views | Đơn đã thanh toán | GMV (VND) |
|---|---:|---:|---:|
| `email` | 1.667 | 81 | 25.308.000 |
| `tiktok` | 7.075 | 263 | 92.948.000 |
| `google` | 5.723 | 186 | 67.046.000 |
| `facebook` | 8.574 | 296 | 101.065.000 |
| `referral` | 2.014 | 74 | 26.605.000 |
| `direct` | 3.313 | 119 | 40.442.000 |
