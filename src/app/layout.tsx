import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'SIDOKPP - Sistem Dokumentasi Penanganan dan Pengelolaan Keluhan Pelanggan',
  description: 'Sistem Dokumentasi Penanganan dan Pengelolaan Keluhan Pelanggan PT Kereta Api Indonesia (Persero)',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="id">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
