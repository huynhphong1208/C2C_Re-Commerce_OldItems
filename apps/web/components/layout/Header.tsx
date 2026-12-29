'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState, FormEvent } from 'react';
import {
  Bell,
  MessageSquare,
  Plus,
  Search,
  ShieldCheck,
  ShoppingCart,
  User,
} from 'lucide-react';
import { STOREFRONT_NAV_LINKS } from './nav-config';

export function Header() {
  const router = useRouter();
  const pathname = usePathname();
  const [query, setQuery] = useState('');

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    router.push(trimmed ? `/tim-kiem?q=${encodeURIComponent(trimmed)}` : '/tim-kiem');
  };

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-card">
      {/* Slim trust bar */}
      <div className="bg-[#1F2933] text-white/90">
        <div className="container flex h-8 items-center justify-center gap-2 text-[11px] font-medium tracking-wide sm:justify-between">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#7BC49E]" strokeWidth={1.75} aria-hidden="true" />
            Tiền giữ hộ qua ReLoop Escrow · Kiểm hàng 72 giờ
          </span>
          <Link
            href="/diem-tai-che"
            className="hidden text-white/75 underline-offset-2 transition hover:text-white hover:underline sm:inline"
          >
            Xem điểm thu gom tái chế →
          </Link>
        </div>
      </div>

      {/* Main bar */}
      <div className="container flex h-16 items-center gap-3 md:gap-6">
        {/* Wordmark */}
        <Link
          href="/"
          className="flex shrink-0 items-baseline gap-0.5 text-xl font-bold tracking-tight text-foreground"
          aria-label="ReLoop Trang chủ"
        >
          <span>Re</span>
          <span className="text-primary">Loop</span>
          <span className="ml-0.5 h-1.5 w-1.5 rounded-full bg-cta" aria-hidden="true" />
        </Link>

        {/* Search */}
        <form onSubmit={handleSearch} className="relative flex-1 max-w-2xl">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm áo khoác jean, Uniqlo, blazer, sneaker..."
            aria-label="Tìm kiếm sản phẩm"
            className="h-10 w-full rounded-full border border-border bg-background/80 pl-10 pr-4 text-sm text-foreground placeholder:text-muted-foreground transition focus:border-primary focus:bg-card focus:outline-none"
          />
        </form>

        {/* Actions */}
        <div className="ml-auto flex shrink-0 items-center gap-1">
          <Link
            href="/tai-khoan/tin-nhan"
            aria-label="Tin nhắn"
            className="hidden h-10 w-10 items-center justify-center rounded-full text-foreground transition hover:bg-secondary md:inline-flex"
          >
            <MessageSquare className="h-[19px] w-[19px]" strokeWidth={1.75} aria-hidden="true" />
          </Link>
          <Link
            href="/tai-khoan/thong-bao"
            aria-label="Thông báo"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full text-foreground transition hover:bg-secondary"
          >
            <Bell className="h-[19px] w-[19px]" strokeWidth={1.75} aria-hidden="true" />
          </Link>
          <Link
            href="/gio-hang"
            aria-label="Giỏ hàng"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full text-foreground transition hover:bg-secondary"
          >
            <ShoppingCart className="h-[19px] w-[19px]" strokeWidth={1.75} aria-hidden="true" />
          </Link>

          <Link
            href="/tai-khoan/ho-so"
            aria-label="Tài khoản"
            className="hidden h-10 w-10 items-center justify-center rounded-full text-foreground transition hover:bg-secondary md:inline-flex"
          >
            <User className="h-[19px] w-[19px]" strokeWidth={1.75} aria-hidden="true" />
          </Link>

          <Link
            href="/kenh-nguoi-ban/dang-tin"
            className="ml-1.5 hidden h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:bg-primary-hover md:inline-flex"
          >
            <Plus className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            Đăng bán
          </Link>
        </div>
      </div>

      {/* Sub navigation */}
      <nav
        aria-label="Điều hướng chính"
        className="hidden border-t border-border/60 md:block"
      >
        <div className="container flex h-10 items-center gap-7 overflow-x-auto scrollbar-none text-[13px] font-medium">
          {STOREFRONT_NAV_LINKS.map((link) => {
            const active =
              link.href === '/'
                ? pathname === '/'
                : pathname?.startsWith(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`relative shrink-0 py-2.5 transition ${
                  active
                    ? 'text-primary after:absolute after:bottom-0 after:left-0 after:right-0 after:h-[2px] after:bg-primary'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </header>
  );
}
