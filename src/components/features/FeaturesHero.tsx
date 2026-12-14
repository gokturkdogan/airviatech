"use client";

import { animate, createTimeline, splitText, stagger } from "animejs";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { afterIntro, prefersReducedMotion } from "@/components/motion/useInView";
import type { Crumb } from "@/components/sections/PageHero";
import { FeaturesRadar } from "@/components/three/scenes";
import { Caps } from "@/components/ui/Caps";

const BASE_HDG = 95;

/**
 * Features hero: the AirviaTech jet holds station over a radar scope of
 * 900+ airlines; direct connections light up and call the aircraft as the
 * beam sweeps past. The slogan reads as an autopilot mode annunciator.
 */
export function FeaturesHero({ title, slogan, crumbs }: { title: string; slogan: string; crumbs: Crumb[] }) {
  const root = useRef<HTMLElement>(null);
  const readout = useRef<HTMLSpanElement>(null);
  const tape = useRef<HTMLDivElement>(null);
  const modes = slogan.split(/\s+–\s+/);

  // entrance, then the annunciator keeps cycling through the three modes
  useEffect(() => {
    const el = root.current;
    if (!el || prefersReducedMotion()) return;
    let tl: ReturnType<typeof createTimeline> | undefined;
    let cycle: ReturnType<typeof animate> | undefined;
    let split: ReturnType<typeof splitText> | undefined;

    const cancel = afterIntro(() => {
      split = splitText(el.querySelector<HTMLElement>("[data-hero-title]")!, {
        words: { wrap: "clip", class: "split-word" },
      });
      el.classList.add("is-ready");
      const leds = el.querySelectorAll("[data-mode-led]");
      tl = createTimeline({ defaults: { ease: "out(4)" } })
        .add(el.querySelectorAll("[data-hero-fade]"), { opacity: [0, 1], duration: 1200 }, 0)
        .add(split.words, { y: ["110%", "0%"], duration: 1500, delay: stagger(90) }, 200)
        .add(el.querySelector("[data-hero-pass]")!, { opacity: [0, 1], y: [40, 0], duration: 1200 }, 900)
        .add(el.querySelectorAll("[data-mode]"), { opacity: [0.25, 1], y: [10, 0], duration: 700, delay: stagger(380) }, 1300)
        .add(leds, { opacity: [0.15, 1], scale: [0.4, 1], duration: 500, delay: stagger(380) }, 1400);
      tl.then(() => {
        cycle = animate(leds, {
          opacity: [1, 0.3, 1],
          duration: 1400,
          delay: stagger(700),
          loopDelay: 1800,
          loop: true,
          ease: "inOut(2)",
        });
      });
    });

    return () => {
      cancel();
      tl?.revert();
      cycle?.revert();
      split?.revert();
      el.classList.remove("is-ready");
    };
  }, []);

  // heading tape turns with the scroll
  useEffect(() => {
    const el = root.current;
    const out = readout.current;
    const strip = tape.current;
    if (!el || !out || !strip) return;
    let raf = 0;
    const render = () => {
      raf = 0;
      const p = Math.min(1, window.scrollY / Math.max(1, window.innerHeight));
      const hdg = (BASE_HDG + p * 90) % 360;
      out.textContent = String(Math.round(hdg)).padStart(3, "0");
      strip.style.backgroundPositionX = `${(-hdg * 4).toFixed(1)}px`;
      el.style.setProperty("--climb", p.toFixed(3));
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
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_70%_at_72%_62%,#23306b_0%,#181c38_55%,#12152c_100%)]" />
        {/* scope grid behind everything */}
        <div className="absolute inset-0 bg-[linear-gradient(rgb(255_255_255/0.035)_1px,transparent_1px),linear-gradient(90deg,rgb(255_255_255/0.035)_1px,transparent_1px)] bg-[size:56px_56px] [mask-image:radial-gradient(ellipse_70%_60%_at_70%_60%,#000,transparent)]" />
        <FeaturesRadar className="absolute inset-0" />
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_70%_55%_at_12%_85%,rgb(18_21_44/0.85),transparent_70%)]" />
        <div
          className="pointer-events-none absolute inset-0 bg-ink-950"
          style={{ opacity: "calc(var(--climb, 0) * 0.35)" }}
        />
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

          {/* slogan as an autopilot mode annunciator */}
          <div
            data-hero-pass
            className="mt-10 max-w-2xl overflow-hidden rounded-2xl border border-white/12 bg-ink-950/45 shadow-[0_30px_70px_-40px_rgb(0_0_0/0.8)] backdrop-blur-md"
          >
            <p className="sr-only">{slogan}</p>
            <div aria-hidden="true" className="grid grid-cols-3 divide-x divide-white/10">
              {modes.map((mode, i) => (
                <div key={mode} data-mode className="flex flex-col gap-3 px-3 py-4 sm:px-5 sm:py-5">
                  <div className="flex items-center justify-end">
                    <span
                      data-mode-led
                      className={`size-2 rounded-full ${i === modes.length - 1 ? "bg-coral shadow-[0_0_12px_2px_rgb(255_90_95/0.7)]" : "bg-emerald-400 shadow-[0_0_12px_2px_rgb(52_211_153/0.6)]"}`}
                    />
                  </div>
                  <span className="font-display text-[0.9rem] font-semibold leading-tight text-white sm:text-xl">{mode}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* heading indicator */}
      <div
        data-hero-fade
        aria-hidden="true"
        className="pointer-events-none absolute bottom-24 right-[clamp(1.25rem,3vw,2.5rem)] hidden flex-col items-center gap-2 lg:flex"
      >
        <div className="relative">
          <div
            ref={tape}
            className="h-6 w-64 border-b border-white/30 bg-[repeating-linear-gradient(90deg,rgb(255_255_255/0.5)_0_1px,transparent_1px_14px)] bg-[length:14px_10px] bg-bottom bg-repeat-x [mask-image:linear-gradient(90deg,transparent,#000_30%,#000_70%,transparent)]"
          />
          <span className="absolute -bottom-1 left-1/2 h-3 w-px -translate-x-1/2 bg-coral" />
        </div>
        <div className="rounded-lg border border-white/15 bg-ink-950/55 px-3 py-2 font-code text-[0.7rem] tracking-[0.14em] text-white backdrop-blur-md">
          <span className="text-fog/50">HDG </span>
          <span ref={readout} className="tabular-nums">
            095
          </span>
          <span className="text-fog/50">°</span>
        </div>
      </div>
    </section>
  );
}
