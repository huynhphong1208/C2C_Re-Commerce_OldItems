'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { toast } from 'sonner';
import { api, apiFetchRaw } from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import { getSocket } from '@/lib/socket';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';

export interface NotificationItem {
  id: number;
  type: string;
  title: string;
  body: string;
  link: string | null;
  readAt: string | null;
  createdAt: string;
}

export function NotificationBell() {
  const { isAuthenticated } = useAuth();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unread, setUnread] = useState(0);

  const load = useCallback(async () => {
    if (!isAuthenticated) {
      setItems([]);
      setUnread(0);
      return;
    }
    try {
      const res = await apiFetchRaw<NotificationItem[]>('/notifications?limit=10');
      setItems(Array.isArray(res.data) ? res.data : []);
      const meta = res.meta as { unreadCount?: number } | undefined;
      setUnread(meta?.unreadCount ?? 0);
    } catch {
      // silent
    }
  }, [isAuthenticated]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!isAuthenticated) return;
    let mounted = true;
    let cleanup: (() => void) | undefined;

    getSocket().then((sock) => {
      if (!sock || !mounted) return;
      const onNew = (n: NotificationItem) => {
        setItems((prev) => [n, ...prev].slice(0, 10));
        setUnread((u) => u + 1);
        toast(n.title, { description: n.body });
      };
      sock.on('notify:new', onNew);
      cleanup = () => {
        sock.off('notify:new', onNew);
      };
    });

    return () => {
      mounted = false;
      cleanup?.();
    };
  }, [isAuthenticated]);

  const markAllRead = async () => {
    try {
      await api.patch('/notifications/read-all');
      setUnread(0);
      setItems((prev) => prev.map((i) => ({ ...i, readAt: i.readAt ?? new Date().toISOString() })));
    } catch {
      // ignore
    }
  };

  if (!isAuthenticated) {
    return (
      <Link
        href="/tai-khoan/thong-bao"
        aria-label="Thông báo"
        className="inline-flex h-10 w-10 items-center justify-center rounded-full text-foreground transition hover:bg-secondary"
      >
        <Bell className="h-[19px] w-[19px]" strokeWidth={1.75} aria-hidden="true" />
      </Link>
    );
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="Thông báo"
          className="relative inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-foreground transition hover:bg-secondary"
        >
          <Bell className="h-[19px] w-[19px]" strokeWidth={1.75} aria-hidden="true" />
          {unread > 0 && (
            <span className="absolute right-1.5 top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-cta px-1 text-[10px] font-bold text-white tabular-price">
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
          <span className="text-sm font-semibold text-foreground">Thông báo</span>
          {unread > 0 && (
            <button
              type="button"
              onClick={markAllRead}
              className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Đã đọc hết
            </button>
          )}
        </div>

        <div className="max-h-80 overflow-y-auto">
          {items.length === 0 ? (
            <p className="py-8 text-center text-xs text-muted-foreground">
              Chưa có thông báo nào.
            </p>
          ) : (
            items.map((n) => (
              <Link
                key={n.id}
                href={n.link || '/tai-khoan/thong-bao'}
                className={`block border-b border-border/60 px-4 py-3 text-xs transition last:border-b-0 hover:bg-secondary/60 ${
                  !n.readAt ? 'bg-accent/40' : ''
                }`}
              >
                <p className="font-semibold text-foreground">{n.title}</p>
                <p className="mt-0.5 line-clamp-2 text-muted-foreground">{n.body}</p>
                <p className="mt-1 text-[10px] text-muted-foreground">
                  {new Date(n.createdAt).toLocaleString('vi-VN')}
                </p>
              </Link>
            ))
          )}
        </div>

        <div className="border-t border-border px-4 py-2 text-center">
          <Link
            href="/tai-khoan/thong-bao"
            className="text-xs font-medium text-primary hover:underline"
          >
            Xem tất cả thông báo
          </Link>
        </div>
      </PopoverContent>
    </Popover>
  );
}
