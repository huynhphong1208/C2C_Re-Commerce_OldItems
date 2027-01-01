'use client';

import { Suspense } from 'react';
import { DashboardFilterBar } from '@/components/charts/DashboardFilterBar';
import { Skeleton } from '@/components/ui/skeleton';

export default function AdminDashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-5">
      <Suspense fallback={<Skeleton className="h-28 w-full rounded-xl" />}>
        <DashboardFilterBar />
      </Suspense>
      <Suspense fallback={<Skeleton className="h-[420px] w-full rounded-xl" />}>
        {children}
      </Suspense>
    </div>
  );
}
