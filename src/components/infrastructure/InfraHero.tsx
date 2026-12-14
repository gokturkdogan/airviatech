"use client";

import { animate, createTimeline, splitText, stagger } from "animejs";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { afterIntro, prefersReducedMotion } from "@/components/motion/useInView";
import type { Crumb } from "@/components/sections/PageHero";
import { InfraCity } from "@/components/three/scenes";
import { Caps } from "@/components/ui/Caps";

/** One beat of a pulse trace, 200 units wide; repeated to fill the monitor. */
const BEAT = "L40 20 L56 20 L64 6 L72 34 L80 20 L96 20 L104 14 L112 20 L200 20";
const TRACE = `M0 20 ${BEAT} ${BEAT.replace(/L(\d+)/g, (_, x) => `L${Number(x) + 200}`)}`;

/**
 * Infrastructure hero: the AirviaTech jet cruises over a city of server racks
 * whose lights blink and whose streets carry data. The slogan sits on a pulse
 * monitor, the platform's heartbeat.
 */
export function InfraHero({ title, slogan, crumbs }: { title: string; slogan: string; crumbs: Crumb[] }) {
  const root = useRef<HTMLElement>(null);
  const trace = useRef<SVGGElement>(null);
  const parts = slogan.split(/\s+–\s+/);

  useEffect(() => {
    const el = root.current;
    if (!el || prefersReducedMotion()) return;
    let tl: ReturnType<typeof createTimeline> | undefined;
    let pulse: ReturnType<typeof animate> | undefined;
    let split: ReturnType<typeof splitText> | undefined;

    const cancel = afterIntro(() => {
      split = splitText(el.querySelector<HTMLElement>("[data-hero-title]")!, {
        words: { wrap: "clip", class: "split-word" },
      });
      el.classList.add("is-ready");
      tl = createTimeline({ defaults: { ease: "out(4)" } })
        .add(el.querySelectorAll("[data-hero-fade]"), { opacity: [0, 1], duration: 1200 }, 0)
        .add(split.words, { y: ["110%", "0%"], duration: 1500, delay: stagger(90) }, 200)
        .add(el.querySelector("[data-hero-pass]")!, { opacity: [0, 1], y: [40, 0], duration: 1200 }, 900)
        .add(el.querySelectorAll("[data-part]"), { opacity: [0, 1], x: [-12, 0], duration: 700, delay: stagger(220) }, 1300);
      if (trace.current) pulse = animate(trace.current, { x: [0, -200], duration: 1800, ease: "linear", loop: true });
    });

    return () => {
      cancel();
      tl?.revert();
      pulse?.revert();
      split?.revert();
      el.classList.remove("is-ready");
    };
  }, []);

  // the city sinks back as the page scrolls on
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
    <section ref={root} className="hero-root relative isolate flex min-h-[100svh] flex-col overflow-hidden lg:min-h-[52rem]">
      <div className="absolute inset-0 -z-10">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_85%_70%_at_70%_70%,#25306a_0%,#181c38_55%,#12152c_100%)]" />
        <InfraCity className="absolute inset-0" />
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_70%_55%_at_12%_85%,rgb(18_21_44/0.85),transparent_70%)]" />
        {/* keeps the headline clear of the racks */}
        <div className="pointer-events-none absolute inset-0 lg:bg-[linear-gradient(90deg,rgb(18_21_44/0.85)_0%,rgb(18_21_44/0.5)_38%,transparent_60%)]" />
        <div className="pointer-events-none absolute inset-0 bg-ink-950" style={{ opacity: "calc(var(--climb, 0) * 0.35)" }} />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-64 bg-gradient-to-b from-transparent via-ink-950/60 to-ink-950" />
      </div>

      <div className="container-x flex flex-1 flex-col pb-12 pt-[calc(var(--header-h)+2.5rem)] lg:pb-24">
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

        <div className="mt-auto max-w-4xl pt-64 sm:pt-56 lg:mt-24 lg:pt-0">
          <h1
            data-hero-title
            className="font-display text-[clamp(2.3rem,6vw,4.6rem)] font-medium leading-[1.1] tracking-[-0.03em] text-white lg:max-w-[36rem] lg:text-[clamp(2.8rem,4vw,4.1rem)] xl:max-w-[42rem]"
          >
            {title}
          </h1>

          {/* slogan on a pulse monitor */}
          <div
            data-hero-pass
            className="mt-10 max-w-2xl overflow-hidden rounded-2xl border border-white/12 bg-ink-950/45 shadow-[0_30px_70px_-40px_rgb(0_0_0/0.8)] backdrop-blur-md"
          >
            <p className="sr-only">{slogan}</p>
            <div aria-hidden="true" className="relative h-12 overflow-hidden border-b border-white/10 [mask-image:linear-gradient(90deg,transparent,#000_12%,#000_88%,transparent)]">
              <svg viewBox="0 0 400 40" preserveAspectRatio="none" className="absolute inset-y-0 left-0 h-full w-[200%]">
                <g ref={trace}>
                  {[0, 400].map((x) => (
                    <path
                      key={x}
                      d={TRACE}
                      transform={`translate(${x} 0)`}
                      fill="none"
                      stroke="url(#infra-pulse)"
                      strokeWidth="1.6"
                      vectorEffect="non-scaling-stroke"
                    />
                  ))}
                </g>
                <defs>
                  <linearGradient id="infra-pulse" x1="0" x2="1">
                    <stop offset="0" stopColor="#67bad5" />
                    <stop offset="1" stopColor="#ff5a5f" />
                  </linearGradient>
                </defs>
              </svg>
            </div>
            <div aria-hidden="true" className="grid grid-cols-3 divide-x divide-white/10">
              {parts.map((part, i) => (
                <div key={part} data-part className="flex items-center gap-2.5 px-3 py-4 sm:px-5">
                  <span className="relative flex size-2 shrink-0">
                    <span
                      className={`absolute inset-0 animate-ping rounded-full ${i === parts.length - 1 ? "bg-coral/60" : "bg-emerald-400/60"}`}
                      style={{ animationDelay: `${i * 0.4}s` }}
                    />
                    <span className={`relative size-2 rounded-full ${i === parts.length - 1 ? "bg-coral" : "bg-emerald-400"}`} />
                  </span>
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
