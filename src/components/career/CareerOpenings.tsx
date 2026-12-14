"use client";

import { animate, scrambleText, stagger } from "animejs";
import { useRef } from "react";
import { prefersReducedMotion, useOnceInView } from "@/components/motion/useInView";
import { SectionHeading } from "@/components/sections/SectionHeading";
import { CareerNetwork } from "@/components/three/scenes";
import { ButtonLink } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";

/**
 * Open positions as a departures list (titles flap into place), beside a
 * globe of routes leaving Istanbul for the Antalya, Dubai and London offices.
 */
export function CareerOpenings({
  title,
  text,
  items,
  cta,
  href,
}: {
  title: string;
  text: string;
  items: string[];
  cta: string;
  href: string;
}) {
  const list = useRef<HTMLUListElement>(null);

  useOnceInView(list, () => {
    const el = list.current;
    if (!el || prefersReducedMotion()) return;
    const flaps = Array.from(el.querySelectorAll("[data-flap]")).map((d, i) =>
      animate(d, { innerHTML: scrambleText({ chars: "A-Z", delay: 250 + i * 180, settleDuration: 300, revealRate: 36 }) }),
    );
    const rows = animate(el.querySelectorAll("[data-row]"), { opacity: [0, 1], x: [-16, 0], delay: stagger(120), duration: 800, ease: "out(3)" });
    return () => {
      flaps.forEach((a) => a.revert());
      rows.revert();
    };
  });

  return (
    <section className="relative overflow-hidden pb-16 pt-24 sm:pt-28">
      <div className="pointer-events-none absolute right-[-20%] top-0 -z-10 h-[680px] w-[680px] rounded-full bg-[radial-gradient(circle,rgb(103_186_213/0.14),transparent_65%)]" />
      <div className="container-x grid items-center gap-10 lg:grid-cols-[1.05fr_1fr] lg:gap-16">
        <div>
          <SectionHeading title={title} text={text} size="lg" />
          <ul ref={list} className="mt-12 divide-y divide-white/8 border-y border-white/8">
            {items.map((job, i) => (
              <li key={job} data-row>
                <a href={href} className="group flex items-center gap-4 py-7 transition-colors hover:bg-white/[0.02] sm:gap-6 sm:px-3">
                  <span className="w-6 shrink-0 font-code text-xs text-coral">0{i + 1}</span>
                  <span className="hidden size-11 shrink-0 place-items-center rounded-full border border-white/12 text-sky-soft sm:grid">
                    <Icon name="briefcase" className="size-5" />
                  </span>
                  <h3
                    data-flap
                    className="flex-1 font-display text-2xl font-semibold tracking-tight text-white transition-colors group-hover:text-sky-soft sm:text-3xl"
                  >
                    {job}
                  </h3>
                  <span className="grid size-12 shrink-0 place-items-center rounded-full border border-white/15 text-white transition-all duration-500 group-hover:rotate-45 group-hover:border-coral group-hover:bg-coral">
                    <Icon name="arrowUpRight" className="size-5" />
                  </span>
                </a>
              </li>
            ))}
          </ul>
          <div className="mt-10">
            <ButtonLink href={href} icon="mail">
              {cta}
            </ButtonLink>
          </div>
        </div>

        <div className="relative mx-auto aspect-square w-full max-w-[560px] max-lg:order-first max-lg:max-w-[420px]">
          <div className="absolute inset-[12%] rounded-full bg-[radial-gradient(circle,rgb(103_186_213/0.18),transparent_70%)] blur-2xl" />
          <CareerNetwork className="absolute inset-0" />
        </div>
      </div>
    </section>
  );
}
