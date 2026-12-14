"use client";

import { useEffect, useRef, useState } from "react";
import { SectionHeading } from "@/components/sections/SectionHeading";
import { FeaturesDeck } from "@/components/three/scenes";

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
/** Scroll distance per feature, in viewport heights. */
const STEP = 0.35;

/**
 * The advanced features beside a deck of fare cards that re-forms for each
 * one. Once the deck and the list are fully on screen they pin, and the
 * scroll steps through the features one at a time.
 */
export function FeatureDeck({ eyebrow, title, items }: { eyebrow: string; title: string; items: string[] }) {
  const track = useRef<HTMLDivElement>(null);
  const pin = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);

  useEffect(() => {
    const el = track.current;
    const stage = pin.current;
    if (!el || !stage) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const top = parseFloat(getComputedStyle(stage).top) || 0;
      const range = el.offsetHeight - stage.offsetHeight;
      const p = range > 0 ? clamp01((top - el.getBoundingClientRect().top) / range) : 0;
      const idx = Math.min(items.length - 1, Math.floor(p * items.length));
      setActive((a) => (a === idx ? a : idx));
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
  }, [items.length]);

  return (
    <div className="mt-24 sm:mt-32">
      <SectionHeading eyebrow={eyebrow} title={title} />

      {/* the track's extra height is the scroll that steps through the features */}
      <div ref={track} className="relative mt-6 lg:mt-8" style={{ height: `calc(100svh - var(--header-h) + ${items.length * STEP * 100}svh)` }}>
        <div ref={pin} className="sticky top-[var(--header-h)] flex h-[calc(100svh-var(--header-h))] items-center">
          <div className="grid w-full items-center gap-5 lg:grid-cols-[1.05fr_1fr] lg:gap-14">
            <div className="relative h-48 overflow-hidden rounded-[2rem] bg-[radial-gradient(ellipse_at_50%_40%,#2a3470_0%,#1b2044_60%,#141834_100%)] shadow-[0_40px_90px_-50px_rgb(27_32_68/0.8)] sm:h-72 lg:h-[min(460px,62svh)]">
              <div className="absolute inset-0 bg-[linear-gradient(rgb(255_255_255/0.04)_1px,transparent_1px),linear-gradient(90deg,rgb(255_255_255/0.04)_1px,transparent_1px)] bg-[size:40px_40px] [mask-image:radial-gradient(ellipse_at_center,#000,transparent_75%)]" />
              <FeaturesDeck className="absolute inset-0" active={active} />
              <div className="pointer-events-none absolute inset-x-5 bottom-4 flex items-center justify-between gap-4">
                <span className="truncate text-[0.8rem] font-medium text-[#ffffff]/85">{items[active]}</span>
                <span aria-hidden="true" className="flex shrink-0 gap-1">
                  {items.map((_, i) => (
                    <span
                      key={i}
                      className={`h-1 rounded-full transition-all duration-500 ${i === active ? "w-6 bg-coral" : i < active ? "w-2 bg-coral/50" : "w-2 bg-[#ffffff]/20"}`}
                    />
                  ))}
                </span>
              </div>
            </div>

            <ul className="border-t border-white/10">
              {items.map((it, i) => {
                const on = i === active;
                return (
                  <li
                    key={it}
                    className={`relative flex items-center border-b border-white/10 py-3 pl-5 transition-colors duration-500 sm:py-4 sm:pl-7 lg:py-[clamp(0.75rem,1.6svh,1.35rem)] ${on ? "bg-white/[0.04]" : ""}`}
                  >
                    <span
                      aria-hidden="true"
                      className={`absolute left-0 top-1/2 w-[3px] -translate-y-1/2 rounded-full bg-coral transition-all duration-500 ${on ? "h-3/5 opacity-100" : "h-0 opacity-0"}`}
                    />
                    <span
                      className={`flex-1 font-display text-base font-semibold leading-snug tracking-tight transition-all duration-500 sm:text-xl lg:text-2xl ${on ? "translate-x-1 text-white" : "text-white/40"}`}
                    >
                      {it}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
