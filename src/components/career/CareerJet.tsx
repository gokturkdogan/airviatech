"use client";

import { useEffect, useRef } from "react";
import type { Arrival } from "@/components/three/Career";
import { CareerArrival } from "@/components/three/scenes";

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/**
 * The hero's jet glides into the intro panel. Progress comes from the panel's
 * scroll position: it arrives while the panel rises into view, then drifts
 * gently as the copy is read.
 */
export function CareerJet({ className }: { className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const progress = useRef<Arrival>({ arrive: 0, drift: 0 });

  useEffect(() => {
    const section = box.current?.closest("section");
    if (!section) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const r = section.getBoundingClientRect();
      const vh = window.innerHeight;
      progress.current.arrive = clamp01((vh - r.top) / (vh * 0.8));
      progress.current.drift = clamp01((vh - r.top) / (r.height + vh));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div ref={box} aria-hidden="true" className={className}>
      <CareerArrival className="absolute inset-0" progress={progress} />
    </div>
  );
}
