'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  AlertTriangle,
  Banknote,
  BarChart3,
  CheckSquare,
  FileText,
  FolderTree,
  Leaf,
  Megaphone,
  Scale,
  Share2,
  ShieldCheck,
  Ticket,
  Users,
} from 'lucide-react';
import { ADMIN_SIDEBAR_LINKS } from './nav-config';

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  BarChart3,
  ShieldCheck,
  AlertTriangle,
  CheckSquare,
  FolderTree,
  Scale,
  Banknote,
  Users,
  FileText,
  Ticket,
  Megaphone,
  Share2,
};

export function AdminSidebar() {
  const pathname = usePathname();

  return (
    <aside className="w-full shrink-0 border-b border-border bg-card p-4 md:min-h-[calc(100vh-4rem)] md:w-64 md:border-b-0 md:border-r">
      <Link
        href="/admin/dashboard/tong-quan"
        className="mb-4 flex items-center gap-2 px-2 font-bold text-primary"
      >
        <Leaf className="h-5 w-5" />
        <span>ReLoop Admin</span>
      </Link>

      <nav className="flex gap-1 overflow-x-auto scrollbar-none md:flex-col">
        {ADMIN_SIDEBAR_LINKS.map((item) => {
          const Icon = ICON_MAP[item.icon] ?? FileText;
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
