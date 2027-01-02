'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { api, apiFetchRaw } from '@/lib/api';
import type { NotificationItem } from '@/components/notify/NotificationBell';
import { Button } from '@/components/ui/button';

export default function NotificationsPage() {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetchRaw<NotificationItem[]>('/notifications?limit=50');
      setItems(Array.isArray(res.data) ? res.data : []);
      const meta = res.meta as { unreadCount?: number } | undefined;
      setUnread(meta?.unreadCount ?? 0);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const markAllRead = async () => {
    await api.patch('/notifications/read-all');
    load();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Thông báo
          </h1>
          <p className="text-sm text-muted-foreground">
            {unread > 0 ? `${unread} thông báo chưa đọc` : 'Bạn đã đọc tất cả thông báo.'}
          </p>
        </div>
        {unread > 0 && (
          <Button variant="outline" size="sm" onClick={markAllRead}>
            <CheckCheck className="mr-1.5 h-4 w-4" />
            Đánh dấu tất cả đã đọc
          </Button>
        )}
      </div>

      {loading ? (
        <div className="rounded-xl border border-border bg-card p-10 text-center text-sm text-muted-foreground">
          Đang tải thông báo...
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card p-12 text-center text-sm text-muted-foreground">
          <Bell className="mx-auto mb-2 h-6 w-6 text-muted-foreground/60" />
          Chưa có thông báo nào.
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          {items.map((n) => (
            <Link
              key={n.id}
              href={n.link || '/tai-khoan/thong-bao'}
              className={`block border-b border-border/70 px-5 py-4 transition last:border-b-0 hover:bg-secondary/50 ${
                !n.readAt ? 'bg-accent/40' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-foreground">{n.title}</p>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {new Date(n.createdAt).toLocaleString('vi-VN')}
                </span>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">{n.body}</p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
