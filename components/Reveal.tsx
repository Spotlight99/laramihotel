"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";

type RevealVariant = "up" | "left" | "right" | "scale";

interface RevealProps {
  children: ReactNode;
  className?: string;
  /** Entrance direction. Default: gentle rise. */
  variant?: RevealVariant;
  /** Stagger delay in ms (capped in CSS by usage; keep ≤ 600). */
  delay?: number;
  as?: "div" | "section" | "article" | "li";
}

/**
 * One-shot scroll reveal (2026 standard: transform + opacity only).
 * JS arms the hidden state only when IntersectionObserver exists and
 * reduced-motion is off — so no-JS / failed-JS visitors always see content.
 */
export default function Reveal({ children, className = "", variant = "up", delay = 0, as = "div" }: RevealProps) {
  const ref = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof window === "undefined" || !("IntersectionObserver" in window)) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    el.classList.add("reveal-armed");
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -40px 0px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const Tag = as as any;
  const variantClass = variant === "up" ? "" : ` reveal-${variant}`;
  const style = delay ? ({ "--reveal-delay": `${delay}ms` } as CSSProperties) : undefined;

  return (
    <Tag ref={ref} className={`reveal${variantClass} ${className}`.trim()} style={style}>
      {children}
    </Tag>
  );
}
