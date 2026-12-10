import { ImageResponse } from "next/og";
import { SITE_URL } from "@/lib/seo";

export const runtime = "edge";
export const alt = "Kelvina Hotel — a calm, comfortable stay in Port Harcourt";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/**
 * Social share image, generated at build/edge time (no external photo
 * dependency, always on-brand). Swap for a real hotel photo later by
 * returning an <img> of a hosted /public photo instead.
 */
export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "72px 84px",
          background: "linear-gradient(135deg, #14302a 0%, #0e2620 55%, #081a16 100%)",
          color: "#ffffff",
          fontFamily: "Georgia, serif",
        }}
      >
        <div
          style={{
            fontSize: 22,
            letterSpacing: 8,
            textTransform: "uppercase",
            color: "#e7c36a",
            fontFamily: "Arial, sans-serif",
            fontWeight: 700,
          }}
        >
          Aleto Eleme · Port Harcourt
        </div>
        <div style={{ fontSize: 92, lineHeight: 1.05, marginTop: 28, fontWeight: 600 }}>
          Kelvina Hotel
        </div>
        <div style={{ fontSize: 36, color: "rgba(255,255,255,0.78)", marginTop: 22, maxWidth: 900 }}>
          A calm, comfortable stay — 29 rooms from ₦3,000. Book direct, no fees.
        </div>
        <div style={{ fontSize: 24, color: "#e7c36a", marginTop: 36, fontFamily: "Arial, sans-serif", fontWeight: 700 }}>
          {SITE_URL.replace("https://", "")}
        </div>
      </div>
    ),
    { ...size }
  );
}
