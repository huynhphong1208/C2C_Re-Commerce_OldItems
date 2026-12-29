'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef } from 'react';
import { track, TRACK_EVENTS } from '@/lib/tracking';

function PageViewTrackerInner() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const lastUrlRef = useRef<string | null>(null);

  useEffect(() => {
    const query = searchParams?.toString();
    const fullUrl = query ? `${pathname}?${query}` : pathname;
    if (lastUrlRef.current === fullUrl) return;
    lastUrlRef.current = fullUrl;
    track(TRACK_EVENTS.PAGE_VIEW, { path: pathname });
  }, [pathname, searchParams]);

  return null;
}

export function PageViewTracker() {
  return (
    <Suspense fallback={null}>
      <PageViewTrackerInner />
    </Suspense>
  );
}

