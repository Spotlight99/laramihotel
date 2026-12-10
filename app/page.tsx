import Navbar from "@/components/Navbar";
import Hero from "@/components/Hero";
import Rooms from "@/components/Rooms";
import Facilities from "@/components/Facilities";
import Location from "@/components/Location";
import Contact from "@/components/Contact";
import Footer from "@/components/Footer";
import ReservationLookup from "@/components/ReservationLookup";
import BackToTop from "@/components/BackToTop";
import Reveal from "@/components/Reveal";
import TrustStrip from "@/components/TrustStrip";
import FaqSection from "@/components/FaqSection";
import { fetchRoomsServer } from "@/lib/rooms-server";

// ISR: the homepage (with rooms baked in) is cached and revalidated every
// 60s server-side, so visitors never wait on a client fetch — or on a
// sleeping backend. A failed server fetch degrades to the client fetch.
export const revalidate = 60;

export default async function Home() {
  let initialRooms: Awaited<ReturnType<typeof fetchRoomsServer>> = [];
  try {
    initialRooms = await fetchRoomsServer();
  } catch {
    initialRooms = [];
  }
  return (
    <main className="relative">
      <a
        href="#rooms"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-forest-950 focus:shadow-lg"
      >
        Skip to rooms
      </a>

      <Navbar />
      <Hero />
      <TrustStrip />
      <Rooms initialRooms={initialRooms} />

      <section className="relative overflow-hidden bg-forest-950 py-20 sm:py-28">
        <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
          <div className="absolute left-1/2 top-0 h-px w-[720px] -translate-x-1/2 bg-gold-500/20" />
          <div className="absolute left-10 top-12 h-64 w-64 rounded-full bg-gold-500/10 blur-3xl" />
          <div className="absolute bottom-10 right-10 h-80 w-80 rounded-full bg-forest-700/25 blur-3xl" />
        </div>
        <div className="relative z-10 mx-auto max-w-7xl px-6">
          <Reveal>
            <ReservationLookup />
          </Reveal>
        </div>
      </section>

      <Reveal as="section">
        <Facilities />
      </Reveal>
      <Reveal as="section">
        <Location />
      </Reveal>
      <FaqSection />
      <Contact />
      <Footer />
      <BackToTop />
    </main>
  );
}
