"use client";

import { Takeoff } from "@/components/three/scenes";

/**
 * Footer finale: a dusk sky behind the 3D take-off scene, with a tower
 * clearance scrolling along the bottom like an ATC transcript.
 */
export function TakeoffStage({ tower, atc, caption }: { tower: string; atc: string; caption: string }) {
  const line = `${tower.toUpperCase()}  ·  ${atc}`;
  return (
    <div className="relative h-[360px] overflow-hidden sm:h-[440px]" aria-hidden="true">
      <div className="absolute inset-0 bg-[linear-gradient(180deg,#0d1231_0%,#1c2152_42%,#4a3f72_70%,#c9766a_88%,#f2a36f_100%)]" />
      <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-ink-950 to-transparent" />
      <Takeoff className="absolute inset-0" />

      <div className="pointer-events-none absolute left-[clamp(1.25rem,4vw,3rem)] top-8 flex items-center gap-3 font-code text-[0.7rem] uppercase tracking-[0.22em] text-white/70">
        <span className="size-1.5 animate-pulse rounded-full bg-emerald-300" />
        RWY 35R · {caption}
      </div>

      <div className="absolute inset-x-0 bottom-0 flex overflow-hidden border-t border-white/10 bg-[#0b0e24]/70 py-2.5 font-code text-[0.7rem] uppercase tracking-[0.18em] text-amber-200/80 backdrop-blur-sm">
        <div className="flex w-max shrink-0 animate-marquee gap-24 pr-24" style={{ "--marquee-duration": "45s" } as React.CSSProperties}>
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className="whitespace-nowrap">
              {line}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
