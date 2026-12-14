"use client";

import { animate, createTimeline, splitText, stagger } from "animejs";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { afterIntro, prefersReducedMotion } from "@/components/motion/useInView";
import type { Crumb } from "@/components/sections/PageHero";
import type { HeroSlot } from "@/components/three/Career";
import { CareerClimb } from "@/components/three/scenes";
import { Caps } from "@/components/ui/Caps";
import { Icon } from "@/components/ui/Icon";

const CRUISE_FT = 12000;
const CEILING_FT = 41000;

/**
 * Career hero: the AirviaTech jet climbs through the cloud deck. Scrolling
 * keeps climbing — the sky darkens, stars come out and the altimeter winds up.
 * The slogan reads as a three-waypoint route the aircraft flies on arrival.
 */
export function CareerHero({ title, slogan, crumbs }: { title: string; slogan: string; crumbs: Crumb[] }) {
  const root = useRef<HTMLElement>(null);
  const readout = useRef<HTMLSpanElement>(null);
  const tape = useRef<HTMLDivElement>(null);
  const slot = useRef<HeroSlot | null>(null);
  const stops = slogan.split(/\s+–\s+/);

  // entrance
  useEffect(() => {
    const el = root.current;
    if (!el || prefersReducedMotion()) return;
    let tl: ReturnType<typeof createTimeline> | undefined;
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
        .add(el.querySelector("[data-route]")!, { scaleX: [0, 1], duration: 1800, ease: "inOut(3)" }, 1300)
        .add(el.querySelector("[data-route-plane]")!, { left: ["0%", "100%"], duration: 1800, ease: "inOut(3)" }, 1300)
        .add(el.querySelectorAll("[data-stop]"), { opacity: [0.3, 1], scale: [0.7, 1], duration: 700, delay: stagger(820) }, 1250)
        // wheels up at the last waypoint
        .add(el.querySelector("[data-route-plane] > span")!, { y: [0, -14], rotate: [45, 20], opacity: [1, 0], duration: 900, ease: "in(2)" }, 3150);
    });

    return () => {
      cancel();
      tl?.revert();
      split?.revert();
      el.classList.remove("is-ready");
    };
  }, []);

  // Desktop: the jet sits level with the headline, between the text and the altimeter.
  useEffect(() => {
    const el = root.current;
    const title = el?.querySelector<HTMLElement>("[data-hero-title]");
    if (!el || !title) return;
    const range = document.createRange();
    // Extent of the text itself, not the block. Once anime.js has split the title,
    // use the word masks: the hidden accessible copy would stretch a range.
    const textBox = () => {
      const masks = Array.from(title.querySelectorAll(".split-word"), (w) => w.parentElement!.getBoundingClientRect());
      if (!masks.length) {
        range.selectNodeContents(title);
        return range.getBoundingClientRect();
      }
      const top = Math.min(...masks.map((m) => m.top));
      const bottom = Math.max(...masks.map((m) => m.bottom));
      return { top, height: bottom - top, right: Math.max(...masks.map((m) => m.right)) };
    };
    const measure = () => {
      const s = el.getBoundingClientRect();
      const r = textBox();
      const left = r.right - s.left + 32;
      const right = s.width - 200; // keep clear of the altimeter
      slot.current = { x: (left + right) / 2 / s.width, y: (r.top + r.height / 2 - s.top) / s.height, w: Math.max(0, right - left) / s.width };
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    ro.observe(title);
    return () => ro.disconnect();
  }, []);

  // altimeter + sky darkening follow the scroll
  useEffect(() => {
    const el = root.current;
    const out = readout.current;
    const strip = tape.current;
    if (!el || !out || !strip) return;
    const reduced = prefersReducedMotion();
    const state = { base: reduced ? CRUISE_FT : 0 };
    const fmt = new Intl.NumberFormat("en-US");
    let raf = 0;

    const render = () => {
      raf = 0;
      const p = Math.min(1, window.scrollY / Math.max(1, window.innerHeight));
      const ft = state.base + p * (CEILING_FT - state.base);
      out.textContent = fmt.format(Math.round(ft / 100) * 100);
      strip.style.backgroundPositionY = `${(ft * 0.05).toFixed(1)}px`;
      el.style.setProperty("--climb", p.toFixed(3));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(render);
    };

    render();
    window.addEventListener("scroll", onScroll, { passive: true });
    let wind: ReturnType<typeof animate> | undefined;
    const cancel = reduced
      ? () => {}
      : afterIntro(() => {
          wind = animate(state, { base: [0, CRUISE_FT], duration: 2800, ease: "out(3)", onUpdate: render });
        });

    return () => {
      window.removeEventListener("scroll", onScroll);
      if (raf) cancelAnimationFrame(raf);
      cancel();
      wind?.cancel();
    };
  }, []);

  return (
    <section ref={root} className="hero-root relative isolate flex min-h-[100svh] flex-col overflow-hidden lg:min-h-0">
      <div className="absolute inset-0 -z-10">
        <div className="sky-gradient absolute inset-0" />
        {/* higher up the sky turns to night */}
        <div
          className="absolute inset-0 bg-[linear-gradient(180deg,#070a1e_0%,#10153a_55%,#1d2959_100%)]"
          style={{ opacity: "calc(var(--climb, 0) * 0.85)" }}
        />
        <CareerClimb className="absolute inset-0" slot={slot} />
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_70%_55%_at_15%_85%,rgb(17_23_55/0.78),transparent_70%)]" />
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

        <div className="mt-auto max-w-4xl pt-56 sm:pt-40 lg:mt-20 lg:pt-0">
          <h1
            data-hero-title
            className="font-display text-[clamp(2.5rem,6.4vw,5rem)] font-medium leading-[1.1] tracking-[-0.03em] text-white lg:max-w-[34rem] lg:text-[clamp(3rem,4.4vw,4.4rem)] xl:max-w-[42rem]"
          >
            {title}
          </h1>

          {/* slogan as a route: three waypoints, flown on arrival */}
          <div
            data-hero-pass
            className="mt-10 max-w-2xl rounded-2xl border border-white/12 bg-ink-950/35 px-4 pb-5 pt-6 shadow-[0_30px_70px_-40px_rgb(0_0_0/0.8)] backdrop-blur-md sm:px-6"
          >
            <p className="sr-only">{slogan}</p>
            <div aria-hidden="true" className="relative grid grid-cols-3">
              <div className="absolute inset-x-[16.67%] top-[7px] h-px">
                <div data-route className="h-full origin-left bg-[repeating-linear-gradient(90deg,rgb(255_255_255/0.55)_0_6px,transparent_6px_12px)]" />
                <div data-route-plane className="absolute -top-[9px] left-full -translate-x-1/2 text-coral">
                  <span className="block rotate-45">
                    <Icon name="plane" className="size-[18px]" />
                  </span>
                </div>
              </div>
              {stops.map((stop, i) => (
                <div key={stop} data-stop className="relative flex flex-col items-center text-center">
                  <span
                    className={`size-[15px] rounded-full border-2 bg-ink-950 ${i === stops.length - 1 ? "border-coral" : "border-sky-soft"}`}
                  />
                  <span className="mt-3 font-code text-[0.62rem] tracking-[0.2em] text-fog/50">0{i + 1}</span>
                  <span className="mt-1 font-display text-[0.95rem] font-semibold leading-tight text-white sm:text-xl">{stop}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* altimeter */}
      <div
        data-hero-fade
        aria-hidden="true"
        className="pointer-events-none absolute right-[clamp(1.25rem,3vw,2.5rem)] top-[60%] hidden -translate-y-1/2 items-center gap-3 lg:flex"
      >
        <div
          ref={tape}
          className="h-72 w-6 border-r border-white/30 bg-[repeating-linear-gradient(180deg,rgb(255_255_255/0.5)_0_1px,transparent_1px_14px)] bg-[length:10px_14px] bg-right bg-repeat-y [mask-image:linear-gradient(transparent,#000_30%,#000_70%,transparent)]"
        />
        <div className="rounded-lg border border-white/15 bg-ink-950/55 px-3 py-2 font-code text-[0.7rem] tracking-[0.14em] text-white backdrop-blur-md">
          <span className="text-fog/50">ALT </span>
          <span ref={readout} className="tabular-nums">
            0
          </span>
          <span className="text-fog/50"> FT</span>
        </div>
      </div>
    </section>
  );
}
