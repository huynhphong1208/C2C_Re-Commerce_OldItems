'use client';

import { RequireAuth } from '@/components/auth/RequireAuth';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { MobileBottomNav } from '@/components/layout/MobileBottomNav';
import { AccountSidebar } from '@/components/layout/AccountSidebar';

export default function AccountLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <div className="container flex flex-1 flex-col gap-5 py-6 md:flex-row">
        <AccountSidebar />
        <main className="flex-1 min-w-0">
          <RequireAuth>{children}</RequireAuth>
        </main>
      </div>
      <Footer />
      <MobileBottomNav />
    </div>
  );
}
