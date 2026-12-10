import type { Metadata } from "next";
import BookingPageClient from "./BookingPageClient";

export const metadata: Metadata = {
  title: "Book a Room in Port Harcourt",
  description:
    "Book your room at Kelvina Hotel, Aleto Eleme Port Harcourt online — live availability, overnight, half-day and short-rest rates from ₦3,000, VAT included, free cancellation before check-in.",
  alternates: { canonical: "/booking" },
  openGraph: {
    title: "Book a Room | Kelvina Hotel Port Harcourt",
    description:
      "Live availability and direct-booking rates from ₦3,000. No agent fees, VAT included, free cancellation before check-in.",
    url: "/booking",
  },
};

export default function BookingPage() {
  return <BookingPageClient />;
}
