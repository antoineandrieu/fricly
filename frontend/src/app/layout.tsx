import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { AuthProvider } from '@/hooks/useAuth';

const inter = Inter({ subsets: ['latin'] });

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#FFFEFA',
};

const socialImage = 'https://fricly.com/brand/fricly-og-1200x630.png';

export const metadata: Metadata = {
  title: 'Fricly - Finances personnelles et familiales',
  description: 'Suivez vos finances en toute simplicité',
  applicationName: 'Fricly',
  icons: {
    icon: [{ url: '/favicon-32.png', sizes: '32x32', type: 'image/png' }, { url: '/favicon-16.png', sizes: '16x16', type: 'image/png' }],
    shortcut: '/favicon.ico',
    apple: '/apple-touch-icon.png',
  },
  openGraph: { title: 'Fricly', images: [{ url: socialImage, width: 1200, height: 630 }] },
  twitter: { card: 'summary_large_image', images: [socialImage] },
  appleWebApp: { capable: true, title: 'Fricly', statusBarStyle: 'default' },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body className={inter.className}>
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}