# ReLoop – Sàn TMĐT Đồ cũ & Thời trang tái chế (C2C Re-commerce) có Ký quỹ (Escrow)

Monorepo sử dụng **pnpm workspaces** gồm:
- `apps/web`: Next.js 14 (App Router, TypeScript, Tailwind CSS) — cổng `3000`
- `apps/api`: NestJS 10 + Prisma 6 (multi-file schema) + PostgreSQL 16 — cổng `4000`, prefix `/api/v1`
- `packages/shared`: `@reloop/shared` (hằng số nghiệp vụ, enum, nhãn tiếng Việt, domain events, types)

Tài liệu kế hoạch và quy ước chung nằm trong thư mục `docs/plans/`:
- `docs/plans/00_QUY_UOC_CHUNG.md` (cả 3 thành viên phải đọc trước khi code)
- `docs/plans/TV1_CORE_ESCROW.md`
- `docs/plans/TV2_CATALOG_ENGAGEMENT.md`
- `docs/plans/TV3_GROWTH_ANALYTICS.md`

---

## 1. Yêu cầu công cụ
- Node.js >= 20
- pnpm >= 10
- Docker Desktop (chạy PostgreSQL 16 và Mailpit)

## 2. Khởi chạy lần đầu

```bash
# 1. Cài đặt toàn bộ dependencies
pnpm install

# 2. Tạo file .env cho API (nếu chưa có)
cp .env.example apps/api/.env

# 3. Khởi động PostgreSQL 16 (cổng host 5433) & Mailpit (1025/8025)
docker compose up -d

# 4. Build package dùng chung & generate Prisma Client
pnpm build:shared
pnpm db:generate

# 5. Đẩy schema lên PostgreSQL & seed 6 tài khoản mẫu
pnpm db:push
pnpm db:seed

# 6. Chạy dev server (mở 2 terminal)
pnpm dev:api   # http://localhost:4000/api/v1/health
pnpm dev:web   # http://localhost:3000
```

> Mailpit Web UI (xem email test khi dev): `http://localhost:8025`

## 3. Tài khoản test mặc định (mật khẩu chung: `Reloop@123`)

| Email | Vai trò | Ghi chú |
|---|---|---|
| `admin@reloop.vn` | ADMIN | Toàn quyền quản trị |
| `mod@reloop.vn` | MODERATOR | Duyệt tin đăng |
| `seller1@reloop.vn` | USER | Đã eKYC (TP. HCM) |
| `seller2@reloop.vn` | USER | Đã eKYC (Hà Nội) |
| `buyer1@reloop.vn` | USER | Đã xác thực SĐT |
| `buyer2@reloop.vn` | USER | Chưa xác thực SĐT |

## 4. Quy trình Git
- `main`: bản nộp cuối (chỉ merge ở Ngày 5).
- `develop`: nhánh tích hợp hằng ngày (PR + 1 người review).
- Nhánh thành viên:
  - TV1: `tv1/core-escrow`
  - TV2: `tv2/catalog-engagement`
  - TV3: `tv3/growth-analytics`
- PR cuối ngày vào `develop` lúc **21:00**, review chéo và merge trước 22:30.
- Commit convention: `feat(orders): ...`, `fix(listings): ...`, `chore: ...`, `docs: ...`, `test: ...`.

## 5. Lưu ý Prisma schema (multi-file)
Schema được tách tại `apps/api/prisma/schema/`:
- `base.prisma`, `auth.prisma`, `order.prisma` — **TV1**
- `catalog.prisma` — **TV2**
- `growth.prisma` — **TV3**

Trong Ngày 1–4 dùng `pnpm db:push` (không tạo migration rời rạc). Ngày 5 tạo 1 baseline migration duy nhất.

