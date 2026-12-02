import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/space-grotesk';
import '@fontsource-variable/jetbrains-mono';
import './globals.css';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export const metadata: Metadata = {
  title: 'MotionParty | The Living Room Party Console',
  description: 'Race, fish, and battle on the big screen with your phone as the controller. A dual-screen party console for up to 8 players.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="bg-canvas text-black min-h-screen selection:bg-arcade-yellow">
        {children}
      </body>
    </html>
  );
}
