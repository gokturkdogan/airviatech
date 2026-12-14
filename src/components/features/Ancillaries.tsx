"use client";

import { useState } from "react";
import { Reveal } from "@/components/motion/Reveal";
import { SplitHeading } from "@/components/motion/SplitHeading";
import { FeaturesCabin } from "@/components/three/scenes";

/**
 * Value-added services beside the cabin. Hovering a service previews it on
 * board; a click (or tap) keeps it there until clicked again. The cabin stays
 * in view on phones while the list scrolls.
 */
export function Ancillaries({ title, intro, items }: { title: string; intro: string; items: string[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const active = hover ?? picked;

  return (
    <div className="container-x grid gap-8 lg:grid-cols-[1fr_1.1fr] lg:items-center lg:gap-16">
      <div className="sticky top-[calc(var(--header-h)+0.75rem)] z-10 self-start lg:static lg:self-auto">
        <div className="relative h-64 overflow-hidden rounded-[2rem] bg-[radial-gradient(ellipse_at_50%_35%,#2a3470_0%,#1b2044_60%,#141834_100%)] shadow-[0_40px_90px_-50px_rgb(27_32_68/0.8)] sm:h-80 lg:aspect-[4/5] lg:h-auto">
          <FeaturesCabin className="absolute inset-0" active={active} />
          {/* the service playing on board */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute left-4 top-4 flex max-w-[80%] items-center gap-2.5 rounded-full border border-[#ffffff]/15 bg-[#12152c]/70 py-1.5 pl-2.5 pr-4 text-[0.8rem] font-medium text-[#ffffff] backdrop-blur-md transition-all duration-500 sm:left-6 sm:top-6 ${
              active === null ? "-translate-y-2 opacity-0" : "translate-y-0 opacity-100"
            }`}
          >
            <span className="size-2 shrink-0 rounded-full bg-coral shadow-[0_0_10px_2px_rgb(255_90_95/0.6)]" />
            <span className="truncate">{active === null ? "" : items[active]}</span>
          </div>
        </div>
      </div>

      <div>
        <SplitHeading as="h3" className="display-md">
          {title}
        </SplitHeading>
        <Reveal delay={120}>
          <p className="mt-5 text-lg leading-relaxed text-fog/80">{intro}</p>
        </Reveal>
        <Reveal stagger={60} as="ul" className="mt-10 grid gap-3 sm:grid-cols-2">
          {items.map((it, i) => {
            const on = active === i;
            const kept = picked === i;
            return (
              <li key={it} className="flex">
                <button
                  type="button"
                  aria-pressed={kept}
                  onPointerEnter={(e) => e.pointerType === "mouse" && setHover(i)}
                  onPointerLeave={() => setHover(null)}
                  onFocus={() => setHover(i)}
                  onBlur={() => setHover(null)}
                  onClick={() => setPicked((p) => (p === i ? null : i))}
                  className={`group flex w-full cursor-pointer items-center gap-3 rounded-2xl border p-4 text-left text-[0.95rem] font-medium text-white transition-all duration-300 ${
                    on ? "-translate-y-0.5 border-coral/60 bg-ink-850 shadow-[0_18px_40px_-24px_rgb(255_90_95/0.55)]" : "border-white/10 bg-ink-850 hover:border-coral/40"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`size-2 shrink-0 rounded-full transition-all duration-300 ${
                      kept ? "bg-coral shadow-[0_0_10px_2px_rgb(255_90_95/0.5)]" : on ? "bg-coral/70" : "bg-white/20"
                    }`}
                  />
                  <span className="flex-1">{it}</span>
                </button>
              </li>
            );
          })}
        </Reveal>
      </div>
    </div>
  );
}
