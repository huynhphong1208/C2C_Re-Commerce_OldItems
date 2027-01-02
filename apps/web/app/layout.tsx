import type { Metadata } from 'next';
import { Be_Vietnam_Pro } from 'next/font/google';
import { PageViewTracker } from '@/components/tracking/PageViewTracker';
import { Toaster } from '@/components/ui/sonner';
import './globals.css';

const beVietnamPro = Be_Vietnam_Pro({
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-be-vietnam-pro',
  display: 'swap',
});

export const metadata: Metadata = {
  title: {
    default: 'ReLoop – Mua bán đồ cũ an tâm với Escrow',
    template: '%s | ReLoop',
  },
  description:
    'Sàn TMĐT đồ cũ & thời trang tái chế C2C có cơ chế ký quỹ Escrow, giao dịch an toàn, góp phần kinh tế tuần hoàn.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="vi" className={beVietnamPro.variable}>
      <body className="min-h-screen bg-background text-foreground antialiased">
        <PageViewTracker />
        {children}
        <Toaster position="top-right" richColors />
      </body>
    </html>
  );
}
