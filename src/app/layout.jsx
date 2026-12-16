import { Instrument_Sans } from 'next/font/google';

import { ToastProvider } from '@/components/ui/toast';
import { AuthProvider } from '@/features/auth/auth-context';

import './globals.css';

// Downloaded once at build time and served by the panel itself.
const appFont = Instrument_Sans({ subsets: ['latin'], display: 'swap', variable: '--font-app' });

export const metadata = {
  title: { default: 'DoorKart Admin', template: '%s · DoorKart Admin' },
  description: 'DoorKart shop administration',
  // An internal tool: it should never appear in search results.
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={appFont.variable}>
      <body className="min-h-screen antialiased">
        <AuthProvider>
          <ToastProvider>{children}</ToastProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
