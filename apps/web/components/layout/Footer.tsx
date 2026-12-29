import Link from 'next/link';
import { ShieldCheck } from 'lucide-react';

export function Footer() {
  return (
    <footer className="mt-20 border-t border-border bg-card pb-20 md:pb-0">
      <div className="container grid gap-10 py-12 md:grid-cols-12">
        <div className="space-y-4 md:col-span-4">
          <Link
            href="/"
            className="inline-flex items-baseline gap-0.5 text-2xl font-bold tracking-tight text-foreground"
          >
            <span>Re</span>
            <span className="text-primary">Loop</span>
            <span className="ml-0.5 h-1.5 w-1.5 rounded-full bg-cta" aria-hidden="true" />
          </Link>
          <p className="max-w-xs text-sm leading-relaxed text-muted-foreground">
            Nền tảng mua bán đồ cũ &amp; thời trang tái chế C2C có cơ chế ký quỹ
            Escrow. Kiểm hàng trước, giải ngân sau.
          </p>
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-escrow">
            <ShieldCheck className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            Giao dịch được bảo vệ bởi ReLoop Escrow
          </div>
        </div>

        <div className="md:col-span-3">
          <h3 className="mb-3.5 text-xs font-semibold uppercase tracking-wider text-foreground">
            Khám phá
          </h3>
          <ul className="space-y-2.5 text-sm text-muted-foreground">
            <li><Link href="/tim-kiem" className="transition hover:text-foreground">Tất cả sản phẩm</Link></li>
            <li><Link href="/gan-toi" className="transition hover:text-foreground">Đồ cũ gần tôi</Link></li>
            <li><Link href="/diem-tai-che" className="transition hover:text-foreground">Điểm thu gom tái chế</Link></li>
            <li><Link href="/campaign/thu-6-xanh" className="transition hover:text-foreground">Thứ 6 Xanh</Link></li>
          </ul>
        </div>

        <div className="md:col-span-3">
          <h3 className="mb-3.5 text-xs font-semibold uppercase tracking-wider text-foreground">
            Hỗ trợ &amp; Chính sách
          </h3>
          <ul className="space-y-2.5 text-sm text-muted-foreground">
            <li><Link href="/blog" className="transition hover:text-foreground">Cơ chế Escrow</Link></li>
            <li><Link href="/blog" className="transition hover:text-foreground">Đổi trả &amp; Khiếu nại</Link></li>
            <li><Link href="/blog" className="transition hover:text-foreground">Tạp chí Sống xanh</Link></li>
            <li><Link href="/verify/demo" className="transition hover:text-foreground">Xác thực chứng từ QR</Link></li>
          </ul>
        </div>

        <div className="md:col-span-2">
          <h3 className="mb-3.5 text-xs font-semibold uppercase tracking-wider text-foreground">
            Liên hệ
          </h3>
          <ul className="space-y-2.5 text-sm text-muted-foreground">
            <li>support@reloop.vn</li>
            <li>TP. Hồ Chí Minh</li>
            <li>ECOM430984</li>
          </ul>
        </div>
      </div>

      <div className="border-t border-border/70 py-5">
        <div className="container flex flex-col items-center justify-between gap-2 text-xs text-muted-foreground sm:flex-row">
          <span>© {new Date().getFullYear()} ReLoop. Đồ án TMĐT C2C Re-Commerce.</span>
          <span>Thanh toán qua VNPay &amp; VietQR · Không COD</span>
        </div>
      </div>
    </footer>
  );
}
