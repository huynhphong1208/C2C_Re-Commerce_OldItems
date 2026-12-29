'use client';

import { Role } from '@reloop/shared';
import { RequireAuth } from '@/components/auth/RequireAuth';
import { AdminSidebar } from '@/components/layout/AdminSidebar';

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <RequireAuth roles={[Role.ADMIN, Role.MODERATOR]}>
      <div className="flex min-h-screen flex-col bg-background md:flex-row">
        <AdminSidebar />
        <main className="flex-1 p-4 md:p-6">{children}</main>
      </div>
    </RequireAuth>
  );
}
