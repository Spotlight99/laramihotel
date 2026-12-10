import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';

/**
 * First-paint skeleton for /booking.
 *
 * Replaces the plain "Loading booking..." text fallback: the shell, form
 * column and image column arrive as layout-matched skeletons, so the route
 * change feels instant and nothing jumps when room data lands.
 */
export default function BookingLoading() {
  return (
    <main className="min-h-screen bg-[#faf9f4]">
      <Navbar />
      <div className="route-skeleton-bar" />
      <div className="route-skeleton-shell">
        <div className="mx-auto max-w-6xl px-5 pb-16 pt-28 sm:px-8 lg:pt-32">
          <div className="skeleton h-3 w-28 rounded" />
          <div className="skeleton mt-4 h-10 w-56 rounded" />
          <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,480px)]">
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-4">
                <div className="skeleton h-[74px] rounded-[4px]" />
                <div className="skeleton h-[74px] rounded-[4px]" />
              </div>
              <div className="skeleton h-[74px] rounded-[4px]" />
              <div className="grid grid-cols-2 gap-4">
                <div className="skeleton h-[74px] rounded-[4px]" />
                <div className="skeleton h-[74px] rounded-[4px]" />
              </div>
              <div className="skeleton h-[104px] rounded-[6px]" />
            </div>
            <div className="skeleton h-[420px] rounded-[6px]" />
          </div>
        </div>
      </div>
      <Footer />
    </main>
  );
}
