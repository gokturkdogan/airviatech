"use client";

import { animate, scrambleText, stagger } from "animejs";
import { useRef } from "react";
import { prefersReducedMotion, useOnceInView } from "@/components/motion/useInView";
import { SectionHeading } from "@/components/sections/SectionHeading";

/** Splits "Infants (INF), …" so the fare codes in brackets can be set as board tiles. */
function parts(line: string) {
  return line.split(/(\([^)]+\))/g).filter(Boolean);
}

/**
 * Supported fare types as a departures board: each line is a row, the fare
 * codes flap into place as the board comes into view.
 */
export function FareBoard({ title, intro, items }: { title: string; intro: string; items: string[] }) {
  const board = useRef<HTMLOListElement>(null);

  useOnceInView(board, () => {
    const el = board.current;
    if (!el || prefersReducedMotion()) return;
    const rows = animate(el.querySelectorAll("[data-row]"), { opacity: [0, 1], x: [-24, 0], delay: stagger(140), duration: 900, ease: "out(3)" });
    const flaps = Array.from(el.querySelectorAll("[data-flap]")).map((d, i) =>
      animate(d, { innerHTML: scrambleText({ chars: "A-Z", delay: 300 + i * 90, settleDuration: 300, revealRate: 30 }) }),
    );
    return () => {
      rows.revert();
      flaps.forEach((a) => a.revert());
    };
  });

  return (
    <section className="relative overflow-hidden py-24 sm:py-32">
      <div className="pointer-events-none absolute left-[-15%] top-10 -z-10 h-[620px] w-[620px] rounded-full bg-[radial-gradient(circle,rgb(255_90_95/0.1),transparent_65%)]" />
      <div className="container-x">
        <SectionHeading title={title} text={intro} as="h3" />
        <ol ref={board} className="mt-14 overflow-hidden rounded-3xl border border-white/10 bg-ink-900/70">
          {items.map((line) => (
            <li
              key={line}
              data-row
              className="flex items-center gap-5 border-b border-white/8 px-6 py-7 last:border-b-0 sm:px-8 sm:py-8"
            >
              <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-coral shadow-[0_0_12px_2px_rgb(255_90_95/0.5)]" />
              <p className="font-display text-xl font-semibold leading-[1.6] tracking-tight text-white sm:text-2xl">
                {parts(line).map((part, k) =>
                  part.startsWith("(") ? (
                    <span key={k} className="ml-0.5 inline-flex items-center rounded-md border border-white/12 bg-ink-950/70 px-2 py-0.5 align-middle font-code text-[0.8em] font-medium tracking-[0.08em] text-sky-soft">
                      <span>(</span>
                      <span data-flap>{part.slice(1, -1)}</span>
                      <span>)</span>
                    </span>
                  ) : (
                    <span key={k}>{part}</span>
                  ),
                )}
              </p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
