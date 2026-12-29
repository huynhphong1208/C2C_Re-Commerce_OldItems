'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { PlusCircle, Shirt, Truck, Wallet } from 'lucide-react';
import { SELLER_SIDEBAR_LINKS } from './nav-config';

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  Shirt,
  PlusCircle,
  Truck,
  Wallet,
};

export function SellerSidebar() {
  const pathname = usePathname();

  return (
    <aside className="w-full shrink-0 rounded-xl border border-border bg-card p-3 md:w-60">
      <h2 className="mb-2 px-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Kênh người bán
      </h2>
      <nav className="flex gap-1 overflow-x-auto scrollbar-none md:flex-col">
        {SELLER_SIDEBAR_LINKS.map((item) => {
          const Icon = ICON_MAP[item.icon] ?? Shirt;
          const active = pathname?.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                active
                  ? 'bg-primary text-primary-foreground'
                  : 'text-foreground hover:bg-secondary'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
