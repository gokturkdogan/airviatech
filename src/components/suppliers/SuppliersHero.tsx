"use client";

import { createTimeline, splitText, stagger } from "animejs";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { afterIntro, prefersReducedMotion } from "@/components/motion/useInView";
import type { Crumb } from "@/components/sections/PageHero";
import { SuppliersOrbit } from "@/components/three/scenes";
import { Caps } from "@/components/ui/Caps";

type Category = { id: string; label: string; items: string[]; color: string };

/**
 * Suppliers hero: every supplier rides its category's orbit around the
 * AirviaTech core while data flows in and the unified answer flows back out.
 * The slogan is a connection chain a packet keeps running along.
 */
export function SuppliersHero({
  title,
  subtitle,
  slogan,
  crumbs,
  categories,
}: {
  title: string;
  subtitle: string;
  slogan: string;
  crumbs: Crumb[];
  categories: Category[];
}) {
  const root = useRef<HTMLElement>(null);
  const parts = slogan.split(/\s+–\s+/);

  useEffect(() => {
    const el = root.current;
    if (!el || prefersReducedMotion()) return;
    let tl: ReturnType<typeof createTimeline> | undefined;
    let chain: ReturnType<typeof createTimeline> | undefined;
    let split: ReturnType<typeof splitText> | undefined;

    const cancel = afterIntro(() => {
      split = splitText(el.querySelector<HTMLElement>("[data-hero-title]")!, {
        words: { wrap: "clip", class: "split-word" },
      });
      el.classList.add("is-ready");
      tl = createTimeline({ defaults: { ease: "out(4)" } })
        .add(el.querySelectorAll("[data-hero-fade]"), { opacity: [0, 1], duration: 1200 }, 0)
        .add(split.words, { y: ["110%", "0%"], duration: 1500, delay: stagger(80) }, 200)
        .add(el.querySelectorAll("[data-hero-rise]"), { opacity: [0, 1], y: [24, 0], duration: 1100 }, 800)
        .add(el.querySelector("[data-hero-pass]")!, { opacity: [0, 1], y: [40, 0], duration: 1200 }, 1000)
        .add(el.querySelectorAll("[data-part]"), { opacity: [0.2, 1], x: [-12, 0], duration: 700, delay: stagger(220) }, 1400);

      // a packet runs the chain; each stage lights up as it passes
      const nodes = el.querySelectorAll("[data-node]");
      tl.then(() => {
        chain = createTimeline({ loop: true, loopDelay: 600, defaults: { ease: "inOut(3)" } })
          .add(el.querySelector("[data-packet]")!, { left: ["0%", "100%"], opacity: [{ to: 1, duration: 200 }, { to: 1, duration: 2000 }, { to: 0, duration: 200 }], duration: 2400 }, 0)
          .add(nodes, { scale: [1, 1.9, 1], opacity: [0.5, 1, 0.75], duration: 700, delay: stagger(950) }, 0);
      });
    });

    return () => {
      cancel();
      tl?.revert();
      chain?.revert();
      split?.revert();
      el.classList.remove("is-ready");
    };
  }, []);

  // the ecosystem drifts up and dims as the page scrolls on
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    let raf = 0;
    const render = () => {
      raf = 0;
      el.style.setProperty("--climb", Math.min(1, window.scrollY / Math.max(1, window.innerHeight)).toFixed(3));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(render);
    };
    render();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <section ref={root} className="hero-root relative isolate flex min-h-[100svh] flex-col overflow-hidden lg:min-h-[50rem]">
      <div className="absolute inset-0 -z-10">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_70%_at_72%_45%,#27306c_0%,#181c38_55%,#12152c_100%)]" />
        <SuppliersOrbit className="absolute inset-0" categories={categories} />
        {/* keeps the headline clear of the orbits */}
        <div className="pointer-events-none absolute inset-0 lg:bg-[linear-gradient(90deg,rgb(18_21_44/0.88)_0%,rgb(18_21_44/0.55)_36%,transparent_58%)]" />
        <div className="pointer-events-none absolute inset-0 bg-ink-950" style={{ opacity: "calc(var(--climb, 0) * 0.45)" }} />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-56 bg-gradient-to-b from-transparent via-ink-950/60 to-ink-950" />
      </div>

      <div className="container-x flex flex-1 flex-col pb-12 pt-[calc(var(--header-h)+2.5rem)] lg:pb-20">
        <nav data-hero-fade aria-label="Breadcrumb">
          <ol className="flex flex-wrap items-center gap-2 text-[0.8rem] text-fog/75">
            <li aria-hidden="true" className="mr-1 h-px w-8 bg-coral" />
            {crumbs.map((c, i) => (
              <li key={i} className="flex items-center gap-2">
                {i > 0 && <span className="text-white/30">/</span>}
                {c.href ? (
                  <Link href={c.href} className="transition-colors hover:text-white">
                    <Caps text={c.label} />
                  </Link>
                ) : (
                  <span className="text-white" aria-current="page">
                    <Caps text={c.label} />
                  </span>
                )}
              </li>
            ))}
          </ol>
        </nav>

        <div className="mt-auto max-w-4xl pt-72 sm:pt-64 lg:my-auto lg:pt-0">
          <h1
            data-hero-title
            className="font-display text-[clamp(2.2rem,6vw,4.4rem)] font-medium leading-[1.1] tracking-[-0.03em] text-white lg:max-w-[38rem] lg:text-[clamp(2.7rem,3.9vw,4rem)] xl:max-w-[44rem]"
          >
            {title}
          </h1>
          <h2 data-hero-rise className="mt-6 max-w-xl font-display text-xl font-medium text-sky sm:text-2xl">
            {subtitle}
          </h2>

          {/* slogan as a connection chain */}
          <div
            data-hero-pass
            className="mt-10 max-w-2xl overflow-hidden rounded-2xl border border-white/12 bg-ink-950/45 shadow-[0_30px_70px_-40px_rgb(0_0_0/0.8)] backdrop-blur-md"
          >
            <p className="sr-only">{slogan}</p>
            <div aria-hidden="true" className="relative h-10 border-b border-white/10">
              <div className="absolute inset-x-[16.6%] top-1/2 h-px -translate-y-1/2 bg-gradient-to-r from-sky/60 via-white/25 to-coral/60" />
              <div className="absolute inset-x-[16.6%] top-1/2 -translate-y-1/2">
                <span data-packet className="absolute top-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white opacity-0 shadow-[0_0_14px_4px_rgb(255_255_255/0.6)]" />
              </div>
              {parts.map((part, i) => (
                <span
                  key={part}
                  data-node
                  className={`absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-4 ring-white/5 ${
                    i === parts.length - 1 ? "bg-coral" : "bg-sky"
                  }`}
                  style={{ left: `${16.6 + i * 33.4}%` }}
                />
              ))}
            </div>
            <div aria-hidden="true" className="grid grid-cols-3 divide-x divide-white/10">
              {parts.map((part) => (
                <div key={part} data-part className="px-2 py-4 text-center sm:px-4">
                  <span className="font-display text-[0.9rem] font-semibold leading-tight text-white sm:text-xl">{part}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
