import type { Metadata, Viewport } from 'next';
import './globals.css';
import { DataProvider } from '@/lib/data';
import { AuthGate } from '@/components/AuthGate';
import { Shell } from '@/components/Shell';

export const metadata: Metadata = {
  title: 'LuxeClean — Recebimentos',
  description: 'Controle simples de recebimentos de clientes',
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, title: 'LuxeClean', statusBarStyle: 'default' },
  icons: { icon: '/icon-192.png', apple: '/apple-touch-icon.png' },
};

export const viewport: Viewport = {
  themeColor: '#0F4541',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&family=Sora:wght@500;600;700&display=swap" rel="stylesheet" />
      </head>
      <body>
        <AuthGate>
          <DataProvider>
            <Shell>{children}</Shell>
          </DataProvider>
        </AuthGate>
      </body>
    </html>
  );
}
