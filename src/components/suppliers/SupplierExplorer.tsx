"use client";

import { animate } from "animejs";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { prefersReducedMotion } from "@/components/motion/useInView";
import { SupplierSystems } from "@/components/three/scenes";

/** Scroll each category holds the stage for, in viewport heights. */
const STEP = 0.9;

type Category = { id: string; label: string; full: string; items: string[]; color: string };

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

/**
 * Supplier categories beside one orbit stage. The section pins while it is
 * read and the page's scroll drives everything continuously: the orbits wind
 * on, the list glides so the category in focus sits mid-way, categories fade
 * with their distance from focus, a rail tracks the progress, and each
 * category's bar fills. Tapping a category scrolls to it.
 */
export function SupplierExplorer({ categories }: { categories: Category[] }) {
  const n = categories.length;
  const [active, setActive] = useState(0);
  const activeRef = useRef(0);
  const progress = useRef(0); // 0..n, shared with the stage every frame
  const track = useRef<HTMLDivElement>(null);
  const pin = useRef<HTMLDivElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const thumb = useRef<HTMLSpanElement>(null);
  const cue = useRef<HTMLSpanElement>(null);
  const caption = useRef<HTMLParagraphElement>(null);
  const bars = useRef<(HTMLSpanElement | null)[]>([]);
  const cat = categories[active];

  useEffect(() => {
    const el = track.current;
    const p = pin.current;
    const vp = viewport.current;
    const ul = list.current;
    if (!el || !p || !vp || !ul) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const t = el.getBoundingClientRect();
      const s = p.getBoundingClientRect();
      const span = t.height - s.height;
      const raw = span > 0 ? clamp((s.top - t.top) / span, 0, 1) * n : 0;
      progress.current = raw;
      const i = Math.min(n - 1, Math.floor(raw));
      if (i !== activeRef.current) {
        activeRef.current = i;
        setActive(i);
      }

      // the list glides: the focus point moves smoothly from one category's middle to the next
      const rows = ul.children as HTMLCollectionOf<HTMLElement>;
      const focus = clamp(raw - 0.5, 0, n - 1);
      const a = Math.floor(focus);
      const b = Math.min(n - 1, a + 1);
      const mid = (r: HTMLElement) => r.offsetTop + r.offsetHeight / 2;
      const centre = mid(rows[a]) + (mid(rows[b]) - mid(rows[a])) * (focus - a);
      const room = Math.max(0, ul.offsetHeight - vp.clientHeight);
      ul.style.transform = `translate3d(0, ${(-clamp(centre - vp.clientHeight / 2, 0, room)).toFixed(1)}px, 0)`;
      for (let k = 0; k < n; k++) rows[k].style.opacity = (1 - Math.min(1, Math.abs(k - focus)) * 0.55).toFixed(3);

      bars.current.forEach((bar, k) => {
        if (bar) bar.style.transform = `scaleX(${k < i ? 1 : k === i ? Math.min(1, raw - i) : 0})`;
      });
      if (thumb.current) thumb.current.style.top = `${((raw / n) * 100).toFixed(2)}%`;
      if (cue.current) cue.current.style.opacity = (1 - clamp(raw * 3, 0, 1)).toFixed(3);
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
  }, [n]);

  // the stage caption slides in with each new category
  useEffect(() => {
    const el = caption.current;
    if (!el || prefersReducedMotion()) return;
    const anim = animate(el, { opacity: [0, 1], y: [14, 0], duration: 800, delay: 450, ease: "out(4)" });
    return () => {
      anim.revert();
    };
  }, [active]);

  // tapping a category scrolls the page to the middle of its stretch
  const jump = (i: number) => {
    const el = track.current;
    const p = pin.current;
    if (!el || !p) return;
    const top = el.getBoundingClientRect().top + window.scrollY - parseFloat(getComputedStyle(p).top || "0");
    const target = top + ((i + 0.5) / n) * (el.offsetHeight - p.offsetHeight);
    if (window.__lenis) window.__lenis.scrollTo(target, { duration: 1.6 });
    else window.scrollTo({ top: target, behavior: prefersReducedMotion() ? "auto" : "smooth" });
  };

  return (
    <div ref={track} className="relative" style={{ height: `calc(100svh - var(--header-h) + ${n * STEP * 100}svh)` }}>
      <div
        ref={pin}
        className="sticky top-[var(--header-h)] flex h-[calc(100svh-var(--header-h))] flex-col gap-4 py-4 lg:grid lg:grid-cols-[1.15fr_1fr] lg:items-stretch lg:gap-12 lg:py-8"
      >
        {/* stage */}
        <div
          className="relative h-[44%] shrink-0 overflow-hidden rounded-[2rem] shadow-[0_40px_90px_-50px_rgb(4_6_20/0.9)] ring-1 ring-white/10 transition-[background] duration-1000 lg:h-auto"
          style={{ background: `radial-gradient(ellipse at 50% 48%, color-mix(in srgb, ${cat.color} 22%, #222a5c) 0%, #1b2044 52%, #12152c 100%)` }}
        >
          <SupplierSystems className="absolute inset-0" categories={categories} active={active} scroll={progress} />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 bg-gradient-to-t from-ink-950/80 to-transparent px-5 pb-4 pt-10 sm:px-7 sm:pb-6">
            <p ref={caption} className="flex items-baseline gap-2.5">
              <span className="size-2 self-center rounded-full" style={{ background: cat.color, boxShadow: `0 0 12px ${cat.color}` }} />
              <span className="font-display text-xl font-bold text-white sm:text-2xl">{cat.label}</span>
              <span className="hidden text-sm text-fog/70 sm:inline">({cat.full})</span>
            </p>
            <span aria-hidden="true" className="flex gap-1.5">
              {categories.map((c, i) => (
                <span
                  key={c.id}
                  className="h-1 rounded-full transition-all duration-500"
                  style={{ width: i === active ? 22 : 8, background: i === active ? c.color : "rgb(255 255 255 / 0.2)" }}
                />
              ))}
            </span>
          </div>
        </div>

        {/* list: glides with the scroll, the category in focus mid-way */}
        <div className="relative flex min-h-0 flex-1 gap-4 lg:gap-6">
          <div
            ref={viewport}
            className="relative min-h-0 flex-1 overflow-hidden [mask-image:linear-gradient(180deg,transparent,#000_7%,#000_93%,transparent)]"
          >
            <ul ref={list} className="py-6 will-change-transform">
              {categories.map((c, i) => {
                const on = i === active;
                return (
                  <li key={c.id} style={{ "--c": c.color } as CSSProperties}>
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => jump(i)}
                      className={`relative w-full cursor-pointer rounded-2xl py-5 pl-5 pr-3 text-left transition-colors duration-500 sm:pl-7 ${on ? "bg-white/[0.04]" : "hover:bg-white/[0.02]"}`}
                    >
                      <span
                        aria-hidden="true"
                        className={`absolute left-0 top-1/2 w-[3px] -translate-y-1/2 rounded-full transition-all duration-500 ${on ? "h-3/5 opacity-100" : "h-0 opacity-0"}`}
                        style={{ background: c.color }}
                      />
                      <span className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                        <span
                          className="size-2.5 self-center rounded-full transition-shadow duration-500"
                          style={{ background: c.color, boxShadow: on ? `0 0 16px 2px ${c.color}` : "none" }}
                        />
                        <span className={`font-display text-2xl font-bold tracking-tight transition-colors duration-500 sm:text-3xl ${on ? "text-white" : "text-white/70"}`}>
                          {c.label}
                        </span>
                        <span className="text-sm text-fog/70 sm:text-base">({c.full})</span>
                      </span>
                      {/* progress through this category's stretch of scroll */}
                      <span aria-hidden="true" className="mt-3 block h-px bg-white/10">
                        <span
                          ref={(el) => {
                            bars.current[i] = el;
                          }}
                          className="block h-full origin-left"
                          style={{ background: c.color, transform: "scaleX(0)" }}
                        />
                      </span>
                      <span className="mt-4 flex flex-wrap gap-1.5">
                        {c.items.map((name) => (
                          <span
                            key={name}
                            className={`rounded-full border px-2.5 py-0.5 text-[0.8rem] transition-colors duration-700 sm:px-3 sm:py-1 sm:text-[0.85rem] ${
                              on
                                ? "border-[color-mix(in_srgb,var(--c)_45%,transparent)] bg-[color-mix(in_srgb,var(--c)_10%,transparent)] text-white"
                                : "border-white/10 text-white/70"
                            }`}
                          >
                            {name}
                          </span>
                        ))}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* progress rail: the thumb rides the scroll; the mouse cue fades once scrolling starts */}
          <div aria-hidden="true" className="relative hidden w-5 shrink-0 flex-col items-center sm:flex">
            <span className="relative my-6 w-px flex-1 bg-white/10">
              {categories.map((c, i) => (
                <span
                  key={c.id}
                  className="absolute left-1/2 size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full transition-colors duration-500"
                  style={{ top: `${((i + 0.5) / n) * 100}%`, background: i <= active ? c.color : "rgb(255 255 255 / 0.25)" }}
                />
              ))}
              <span
                ref={thumb}
                className="absolute left-1/2 h-10 w-[3px] -translate-x-1/2 -translate-y-1/2 rounded-full transition-[background] duration-500"
                style={{ top: "0%", background: cat.color, boxShadow: `0 0 14px ${cat.color}` }}
              />
            </span>
            <span ref={cue} className="mb-1 flex h-8 w-5 justify-center rounded-full border border-white/30 pt-1.5">
              <span className="size-1 animate-bounce rounded-full bg-white/80" />
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
