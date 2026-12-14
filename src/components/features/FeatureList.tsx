"use client";

import { useEffect, useRef, useState } from "react";
import { SectionHeading } from "@/components/sections/SectionHeading";
import { FeaturesMorph } from "@/components/three/scenes";
import { Icon } from "@/components/ui/Icon";

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
/** The sculpture holds each feature at least this long (ms), so a quick scroll still reads one by one. */
const DWELL = 1100;

/**
 * The advanced features beside a particle sculpture that re-forms for the one
 * being read. The sculpture stays in view while the list scrolls past it.
 */
export function FeatureList({ eyebrow, title, items }: { eyebrow: string; title: string; items: string[] }) {
  const list = useRef<HTMLOListElement>(null);
  // where the scroll is vs. what is shown: the shown feature steps toward the scroll one at a time
  const [target, setTarget] = useState(0);
  const [active, setActive] = useState(0);
  const changed = useRef(0);

  useEffect(() => {
    if (active === target) return;
    const wait = Math.max(0, changed.current + DWELL - performance.now());
    const id = window.setTimeout(() => {
      changed.current = performance.now();
      setActive((a) => a + Math.sign(target - a));
    }, wait);
    return () => window.clearTimeout(id);
  }, [active, target]);

  useEffect(() => {
    const el = list.current;
    if (!el) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const p = clamp01((window.innerHeight * 0.6 - r.top) / r.height);
      const idx = Math.min(items.length - 1, Math.floor(p * items.length));
      setTarget((a) => (a === idx ? a : idx));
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
      <div className="mt-12 grid gap-6 lg:mt-16 lg:grid-cols-[1.05fr_1fr] lg:gap-14">
        {/* the sculpture stays beside the list; on phones it rides above it */}
        <div className="sticky top-[calc(var(--header-h)+0.75rem)] z-10 self-start lg:top-[calc(var(--header-h)+2rem)]">
          <div className="relative h-56 overflow-hidden rounded-3xl max-lg:border max-lg:border-white/10 max-lg:bg-ink-900/90 max-lg:backdrop-blur-md sm:h-72 lg:h-[460px] lg:overflow-visible">
            <FeaturesMorph className="absolute inset-0" active={active} />
          </div>
        </div>

        <ol ref={list} className="border-t border-white/10">
          {items.map((it, i) => {
            const on = i === active;
            return (
              <li
                key={it}
                className={`flex items-center gap-5 border-b border-white/10 py-6 transition-colors duration-500 sm:gap-6 sm:px-4 sm:py-8 ${on ? "bg-white/[0.03]" : ""}`}
              >
                <span
                  className={`flex-1 font-display text-xl font-semibold tracking-tight transition-colors duration-500 sm:text-2xl ${on ? "text-white" : "text-white/45"}`}
                >
                  {it}
                </span>
                <span
                  className={`grid size-9 shrink-0 place-items-center rounded-full border transition-all duration-500 ${on ? "border-coral bg-coral text-[#fff]" : "border-white/15 text-white/40"}`}
                >
                  <Icon name="plane" className="size-4" />
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
