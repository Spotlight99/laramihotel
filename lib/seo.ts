/**
 * Single source of truth for Kelvina Hotel's public facts used by metadata
 * and structured data (JSON-LD). Keep these identical to the Google Business
 * Profile listing (name, address, phone) — consistency is a ranking signal.
 *
 * Check-in (6pm) and check-out (12pm following day) times confirmed by
 * Emmanuel (2026-12-10).
 */

export const SITE_URL = "https://kelvinahotel.vercel.app";

export const HOTEL = {
  name: "Kelvina Hotel",
  legalName: "Kelvina Hotel",
  url: SITE_URL,
  telephone: "+2348146800508",
  telephoneDisplay: "+234 814 680 0508",
  whatsapp: "https://wa.me/2348146800508",
  description:
    "Kelvina Hotel is a comfortable, affordable hotel in Aleto Eleme, Port Harcourt, Rivers State — 29 modern rooms and suites with an in-house restaurant, lounge, karaoke club and salon. Book direct for the best rates with no agent fees.",
  streetAddress: "No 10 Chief Chung Street, Aleto Eleme",
  addressLocality: "Port Harcourt",
  addressRegion: "Rivers State",
  addressCountry: "NG",
  geo: { latitude: 4.8185, longitude: 7.0922 },
  // Real rate-card range across all 29 rooms (overnight ₦3,000–₦90,000).
  priceRange: "₦3,000 – ₦90,000",
  priceCurrency: "NGN",
  minPrice: "3000",
  maxPrice: "90000",
  // Confirmed by Emmanuel (2026-12-10): check-in 6pm, check-out 12pm following day.
  checkInTime: "18:00",
  checkOutTime: "12:00",
} as const;

/** Amenities actually offered on the site — only these go into schema. */
export const HOTEL_AMENITIES = [
  "Free Wi-Fi",
  "Air conditioning",
  "In-house restaurant",
  "Lounge",
  "Karaoke club",
  "Salon services",
  "Barbecue & grilling facilities",
  "24-hour security and CCTV",
  "24/7 power supply",
  "Secure parking",
  "24-hour reception",
] as const;

const amenityFeatures = HOTEL_AMENITIES.map((name) => ({
  "@type": "LocationFeatureSpecification",
  name,
  value: true,
}));

/** Hotel (LodgingBusiness) structured data — server-rendered in <head> via layout. */
export const hotelJsonLd = {
  "@context": "https://schema.org",
  "@type": "Hotel",
  "@id": `${SITE_URL}/#hotel`,
  name: HOTEL.name,
  legalName: HOTEL.legalName,
  url: HOTEL.url,
  description: HOTEL.description,
  telephone: HOTEL.telephone,
  priceRange: HOTEL.priceRange,
  currenciesAccepted: "NGN",
  paymentAccepted: "Cash, Bank transfer",
  checkinTime: HOTEL.checkInTime,
  checkoutTime: HOTEL.checkOutTime,
  address: {
    "@type": "PostalAddress",
    streetAddress: HOTEL.streetAddress,
    addressLocality: HOTEL.addressLocality,
    addressRegion: HOTEL.addressRegion,
    addressCountry: HOTEL.addressCountry,
  },
  geo: {
    "@type": "GeoCoordinates",
    latitude: HOTEL.geo.latitude,
    longitude: HOTEL.geo.longitude,
  },
  hasMap: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${HOTEL.name}, ${HOTEL.streetAddress}, ${HOTEL.addressLocality}`
  )}`,
  openingHoursSpecification: {
    "@type": "OpeningHoursSpecification",
    dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
    opens: "00:00",
    closes: "23:59",
  },
  amenityFeature: amenityFeatures,
  // aggregateRating is deliberately absent: only real, collected on-site
  // reviews may be marked up. Add it once genuine guest reviews exist.
};

/** FAQ content — rendered visibly on the homepage AND as FAQPage schema. */
export const FAQ_ITEMS = [
  {
    question: "Where is Kelvina Hotel located in Port Harcourt?",
    answer:
      "Kelvina Hotel is at No 10 Chief Chung Street, Aleto Eleme, Rivers State — easy to reach from Port Harcourt's business districts and the Eleme–Onne axis, for both business and leisure stays.",
  },
  {
    question: "How much does a room cost at Kelvina Hotel?",
    answer:
      "Rooms range from ₦3,000 to ₦90,000 depending on the room and rate. Most rooms offer an overnight rate plus a half-day (4-hour) option, and selected rooms offer a short-rest rate. All prices shown online include VAT, and booking direct carries no agent fees.",
  },
  {
    question: "What time is check-in and check-out?",
    answer:
      "Check-in is from 6:00pm, and check-out is 12:00 noon on the following day. If you need an earlier check-in or a later check-out, message reception on WhatsApp at +234 814 680 0508 and we will do our best to help.",
  },
  {
    question: "How do I book a room at Kelvina Hotel?",
    answer:
      "Check live availability on this website, choose your room and dates, and complete the booking form to get an instant booking reference. Payment is confirmed over WhatsApp with your receipt. You can also call or WhatsApp reception on +234 814 680 0508.",
  },
  {
    question: "Can I cancel or change my booking?",
    answer:
      "Yes. Bookings can be cancelled free of charge at any time before check-in. To change or cancel, use the booking reference on the reservation lookup page or message us on WhatsApp.",
  },
  {
    question: "What facilities does Kelvina Hotel have?",
    answer:
      "On site you'll find an in-house restaurant, lounge and karaoke club, salon services, barbecue and grilling facilities, 24-hour security with CCTV, secure parking, free Wi-Fi, air-conditioned rooms and 24/7 power supply.",
  },
] as const;

export const faqJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: FAQ_ITEMS.map((item) => ({
    "@type": "Question",
    name: item.question,
    acceptedAnswer: { "@type": "Answer", text: item.answer },
  })),
};

/** Website entity (no sitelinks searchbox — no on-site search to point it at). */
export const websiteJsonLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": `${SITE_URL}/#website`,
  name: HOTEL.name,
  url: HOTEL.url,
  publisher: { "@id": `${SITE_URL}/#hotel` },
  inLanguage: "en-NG",
};

// Only indexable routes belong in the sitemap. /reservation is deliberately
// noindex (private booking lookup) — listing it here made Google drop the
// whole sitemap's trust and stall indexing for days.
export const PUBLIC_ROUTES = [
  { path: "/", priority: 1.0, changeFrequency: "daily" as const },
  { path: "/booking", priority: 0.8, changeFrequency: "weekly" as const },
];
