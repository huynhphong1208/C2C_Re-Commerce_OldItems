'use client';

import type { Role } from '@reloop/shared';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useAuth } from '@/hooks/useAuth';

interface RequireAuthProps {
  children: React.ReactNode;
  roles?: Role[];
  fallback?: React.ReactNode;
}

export function RequireAuth({ children, roles, fallback }: RequireAuthProps) {
  const { user, isLoading, isAuthenticated } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      const next = encodeURIComponent(pathname || '/');
      router.replace(`/dang-nhap?next=${next}`);
    }
  }, [isLoading, isAuthenticated, pathname, router]);

  if (isLoading) {
    return (
      fallback ?? (
        <div className="flex min-h-[240px] items-center justify-center text-sm text-slate-500">
          Đang kiểm tra phiên đăng nhập...
        </div>
      )
    );
  }

  if (!isAuthenticated || !user) {
    return null;
  }

  if (roles && roles.length > 0 && !roles.includes(user.role)) {
    return (
      <div className="mx-auto my-12 max-w-md rounded-xl border border-red-200 bg-red-50 p-6 text-center">
        <h2 className="text-lg font-semibold text-red-800">
          403 – Không có quyền truy cập
        </h2>
        <p className="mt-2 text-sm text-red-700">
          Tài khoản hiện tại không đủ quyền để xem nội dung này.
        </p>
      </div>
    );
  }

  return <>{children}</>;
}

