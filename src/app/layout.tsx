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
    'See the future of every food shipment before it happens. Predict, simulate, optimise, and preserve perishable supply chains.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} h-full dark`}>
      <body className="min-h-full bg-[#080D18] text-[#E6EEF8] font-sans antialiased selection:bg-[#28D7C0]/30 selection:text-[#E6EEF8]">
        {children}
      </body>
    </html>
  );
}
