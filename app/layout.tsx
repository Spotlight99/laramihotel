import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Playfair_Display, Lato } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/lib/authContext";
import ScrollRestoration from "@/components/ScrollRestoration";
import TransitionProvider from "@/components/transitions/TransitionProvider";
import PageCurtain from "@/components/transitions/PageCurtain";
import RouteProgress from "@/components/transitions/RouteProgress";
import { SITE_URL, HOTEL, hotelJsonLd, websiteJsonLd } from "@/lib/seo";

/* Self-hosted fonts (next/font): no render-blocking Google stylesheet,
   no layout shift, and far better Core Web Vitals than the old <link>. */
const playfair = Playfair_Display({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-playfair",
  display: "swap",
});

const lato = Lato({
  subsets: ["latin"],
  weight: ["300", "400", "700"],
  variable: "--font-lato",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Kelvina Hotel Port Harcourt | Hotel in Aleto Eleme from ₦3,000",
    template: "%s | Kelvina Hotel Port Harcourt",
  },
  description:
    "Book Kelvina Hotel in Aleto Eleme, Port Harcourt — 29 comfortable rooms from ₦3,000 with restaurant, lounge, karaoke club & 24/7 power. Best rates when you book direct, VAT included.",
  keywords: [
    "hotel in Port Harcourt",
    "hotels in Port Harcourt",
    "hotel Aleto Eleme",
    "affordable hotel Port Harcourt",
    "Kelvina Hotel",
    "hotel near Eleme Onne Port Harcourt",
    "best hotel in Port Harcourt",
    "book hotel Port Harcourt direct",
  ],
  authors: [{ name: HOTEL.name }],
  creator: HOTEL.name,
  publisher: HOTEL.name,
  alternates: { canonical: "/" },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 },
  },
  openGraph: {
    type: "website",
    locale: "en_NG",
    url: SITE_URL,
    siteName: HOTEL.name,
    title: "Kelvina Hotel Port Harcourt | Rooms from ₦3,000 in Aleto Eleme",
    description:
      "29 rooms & suites in Aleto Eleme, Port Harcourt — restaurant, lounge, karaoke club, 24/7 power. Book direct for the best rate, no agent fees, VAT included.",
    images: [
      {
        url: "/opengraph-image",
        width: 1200,
        height: 630,
        alt: "Kelvina Hotel — a calm, comfortable stay in Port Harcourt",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Kelvina Hotel Port Harcourt | Rooms from ₦3,000",
    description:
      "Comfortable rooms from ₦3,000 in Aleto Eleme, Port Harcourt. Restaurant, lounge & karaoke. Book direct — no fees.",
    images: ["/opengraph-image"],
  },
  icons: { icon: "/icon.svg" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-NG" className={`${playfair.variable} ${lato.variable}`}>
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(hotelJsonLd) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteJsonLd) }}
        />
      </head>
      <body className="font-body antialiased">
        {/* PageCurtain renders outside the transition tree — it covers the full
            document on hard loads only; pointer-events:none so it never blocks
            ScrollRestoration's instant scrollTo or any click underneath. */}
        <PageCurtain />
        {/* RouteProgress needs Suspense — it reads useSearchParams which
            triggers CSR bailout in static pages without a boundary. */}
        <Suspense fallback={null}>
          <RouteProgress />
        </Suspense>
        <ScrollRestoration />
        <TransitionProvider>
          <AuthProvider>{children}</AuthProvider>
        </TransitionProvider>
      </body>
    </html>
  );
}
