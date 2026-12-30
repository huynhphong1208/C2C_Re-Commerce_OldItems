'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState, FormEvent } from 'react';
import {
  Bell,
  LogOut,
  MessageSquare,
  Plus,
  Search,
  ShieldCheck,
  ShoppingCart,
  User,
} from 'lucide-react';
import { Role } from '@reloop/shared';
import { useAuth } from '@/hooks/useAuth';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { STOREFRONT_NAV_LINKS } from './nav-config';

export function Header() {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isAuthenticated, logout } = useAuth();
  const [query, setQuery] = useState('');

  const handleLogout = async () => {
    await logout();
    router.push('/');
  };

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

          {isAuthenticated && user ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label="Menu tài khoản"
                  className="hidden h-9 items-center gap-2 rounded-full border border-border bg-background/80 px-2.5 text-sm font-medium text-foreground transition hover:border-primary md:inline-flex"
                >
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                    {(user.fullName || user.username)[0]?.toUpperCase()}
                  </span>
                  <span className="max-w-[100px] truncate">{user.username}</span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuLabel className="truncate font-normal">
                  <p className="truncate text-sm font-semibold text-foreground">{user.fullName}</p>
                  <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href="/tai-khoan/ho-so">Hồ sơ cá nhân</Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/tai-khoan/don-mua">Đơn mua</Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/kenh-nguoi-ban/tin-dang">Kênh người bán</Link>
                </DropdownMenuItem>
                {(user.role === Role.ADMIN || user.role === Role.MODERATOR) && (
                  <DropdownMenuItem asChild>
                    <Link href="/admin/duyet-tin">Trang quản trị</Link>
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={handleLogout}
                  className="cursor-pointer text-destructive focus:text-destructive"
                >
                  <LogOut className="mr-2 h-4 w-4" />
                  Đăng xuất
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Link
              href="/dang-nhap"
              className="hidden h-9 items-center gap-1.5 rounded-full border border-border px-3.5 text-sm font-medium text-foreground transition hover:border-primary md:inline-flex"
            >
              <User className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              Đăng nhập
            </Link>
          )}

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
