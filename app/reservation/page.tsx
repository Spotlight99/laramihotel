import type { Metadata } from "next";
import ReservationPageClient from "./ReservationClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Look Up Your Reservation",
  description:
    "Find your Kelvina Hotel booking with your reference code — view dates, room, amount due and download your receipt.",
  alternates: { canonical: "/reservation" },
  robots: { index: false, follow: true },
};

export default function ReservationPage() {
  return <ReservationPageClient />;
}
