"use client";

import { useEffect, useRef, useState } from "react";
import { SectionHeading } from "@/components/sections/SectionHeading";
import { FeaturesMorph } from "@/components/three/scenes";
import { Icon } from "@/components/ui/Icon";

/** Hover intent (ms): passing over a row on the way to another doesn't trigger it. */
const INTENT = 120;

/**
 * The advanced features beside a particle sculpture. Hovering a feature (or
 * tapping it on touch screens) re-forms the sculpture for it; the last one
 * stays until another is chosen.
 */
export function FeatureList({ eyebrow, title, items }: { eyebrow: string; title: string; items: string[] }) {
  const [active, setActive] = useState(0);
  const timer = useRef(0);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const intend = (i: number) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setActive(i), INTENT);
  };

  return (
    <div className="mt-24 sm:mt-32">
      <SectionHeading eyebrow={eyebrow} title={title} />
      <div className="mt-12 grid gap-6 lg:mt-16 lg:grid-cols-[1.05fr_1fr] lg:items-start lg:gap-14">
        {/* the sculpture stays beside the list; on phones it rides above it */}
        <div className="sticky top-[calc(var(--header-h)+0.75rem)] z-10 self-start lg:top-[calc(var(--header-h)+2rem)]">
          <div className="relative h-56 overflow-hidden rounded-[2rem] bg-[radial-gradient(ellipse_at_50%_40%,#2a3470_0%,#1b2044_58%,#12152c_100%)] shadow-[0_40px_90px_-50px_rgb(27_32_68/0.8)] sm:h-72 lg:h-[460px]">
            <div className="absolute inset-0 bg-[linear-gradient(rgb(255_255_255/0.04)_1px,transparent_1px),linear-gradient(90deg,rgb(255_255_255/0.04)_1px,transparent_1px)] bg-[size:40px_40px] [mask-image:radial-gradient(ellipse_at_center,#000,transparent_75%)]" />
            <FeaturesMorph className="absolute inset-0" active={active} />
          </div>
        </div>

        <ul className="border-t border-white/10" onPointerLeave={() => window.clearTimeout(timer.current)}>
          {items.map((it, i) => {
            const on = i === active;
            return (
              <li key={it}>
                <button
                  type="button"
                  aria-pressed={on}
                  onPointerEnter={(e) => e.pointerType === "mouse" && intend(i)}
                  onFocus={() => setActive(i)}
                  onClick={() => setActive(i)}
                  className={`flex w-full cursor-pointer items-center gap-5 border-b border-white/10 py-6 text-left transition-colors duration-500 sm:gap-6 sm:px-4 sm:py-8 ${on ? "bg-white/[0.03]" : "hover:bg-white/[0.02]"}`}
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
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
