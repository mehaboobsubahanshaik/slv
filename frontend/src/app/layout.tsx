import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import { Inter, Sora } from "next/font/google";
import { Providers } from "@/components/layout/Providers";
import { Header } from "@/components/layout/Header";
import { Logo } from "@/components/brand/Logo";
import { SITE } from "@/lib/site";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"], display: "swap" });
const sora = Sora({ variable: "--font-sora", subsets: ["latin"], display: "swap" });

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: `${SITE.brand} — ${SITE.legalName}`,
    template: `%s · ${SITE.shortName}`,
  },
  description: `${SITE.blurb} ${SITE.address.line1}, ${SITE.address.area}, ${SITE.address.city}.`,
  applicationName: SITE.brand,
  openGraph: {
    title: SITE.brand,
    description: SITE.blurb,
    images: ["/images/hero-poster.webp"],
    type: "website",
    locale: "en_IN",
  },
};

export const viewport: Viewport = {
  themeColor: "#040405",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${sora.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <Providers>
          {/* the header reads the current path, which is only known at request time on dynamic routes */}
          <Suspense
            fallback={
              <header className="glass fixed inset-x-0 top-0 z-[80] border-x-0 border-t-0">
                <div className="container-page flex h-[var(--header-h)] items-center">
                  <Logo compact />
                </div>
              </header>
            }
          >
            <Header />
          </Suspense>
          {children}
        </Providers>
      </body>
    </html>
  );
}
