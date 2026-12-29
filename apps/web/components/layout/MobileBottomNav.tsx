'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, MessageSquare, Plus, Search, User } from 'lucide-react';

const ITEMS = [
  { label: 'Trang chủ', href: '/', icon: Home },
  { label: 'Tìm kiếm', href: '/tim-kiem', icon: Search },
  { label: 'Đăng bán', href: '/kenh-nguoi-ban/dang-tin', icon: Plus, isCta: true },
  { label: 'Tin nhắn', href: '/tai-khoan/tin-nhan', icon: MessageSquare },
  { label: 'Tôi', href: '/tai-khoan/ho-so', icon: User },
];

export function MobileBottomNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Điều hướng di động"
      className="fixed bottom-0 left-0 right-0 z-40 border-t border-border bg-card/98 backdrop-blur md:hidden"
    >
      <div className="grid h-16 grid-cols-5 items-center px-1">
        {ITEMS.map((item) => {
          const Icon = item.icon;
          const active =
            item.href === '/' ? pathname === '/' : pathname?.startsWith(item.href);

          if (item.isCta) {
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-label="Đăng bán sản phẩm"
                className="flex min-h-[44px] flex-col items-center justify-center gap-0.5"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-primary-foreground transition active:opacity-90">
                  <Icon className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
                </span>
              </Link>
            );
          }

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex min-h-[44px] flex-col items-center justify-center gap-1 text-[11px] font-medium transition ${
                active ? 'text-primary' : 'text-muted-foreground'
              }`}
            >
              <Icon className="h-5 w-5" strokeWidth={active ? 2 : 1.75} aria-hidden="true" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
