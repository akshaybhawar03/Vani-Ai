/**
 * app/layout.js
 * ------------------------------------------------------------
 * Root layout — App Router me yeh file zaroori hai.
 * Yahan globals.css import hoti hai aur <html>/<body> banta hai.
 */

import './globals.css';

export const metadata = {
  title: 'Vaani — AI Voice Agent',
  description: 'Multi-language AI voice agent (inbound + outbound + reminders). Runs on free tiers.',
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#ffffff',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en-IN">
      <body>{children}</body>
    </html>
  );
}
