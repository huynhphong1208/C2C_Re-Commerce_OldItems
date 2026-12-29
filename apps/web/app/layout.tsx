import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'ReLoop – Sàn TMĐT Đồ cũ & Thời trang tái chế có Ký quỹ (Escrow)',
  description: 'Mua bán đồ cũ an tâm – Tiền giữ hộ, hàng đúng mô tả.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi">
      <body className="antialiased min-h-screen">{children}</body>
    </html>
  );
}

