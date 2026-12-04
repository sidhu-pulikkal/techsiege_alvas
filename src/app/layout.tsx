import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'ChillGuard — Cold-Chain & Food-Loss Decision Platform',
  description:
    'Cold-chain and food-loss decision platform for Indian perishable logistics.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} h-full`}>
      <body className="min-h-full bg-[#F5F7F7] text-[#1B2326] font-sans antialiased selection:bg-[#1F5C66]/15 selection:text-[#153F46]">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-[#1F5C66] focus:px-3 focus:py-2 focus:text-xs focus:font-semibold focus:text-white focus:outline-none focus:ring-2 focus:ring-[#153F46]"
        >
          Skip to main content
        </a>
        {children}
      </body>
    </html>
  );
}
