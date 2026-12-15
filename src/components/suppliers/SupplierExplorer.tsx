"use client";

import { animate } from "animejs";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { prefersReducedMotion } from "@/components/motion/useInView";
import { SupplierSystems } from "@/components/three/scenes";

/** Hover intent (ms): passing over a row on the way to another doesn't trigger it. */
const INTENT = 120;
/** Reading line when the pointer isn't over the list, as a share of the viewport height. */
const LINE = 0.5;

type Category = { id: string; label: string; full: string; items: string[]; color: string };

/**
 * Supplier categories beside one orbit stage, as on the infrastructure page:
 * the category under the pointer (or, with the pointer elsewhere, under a line
 * at mid-screen) takes over the stage as the page scrolls. Tapping works on
 * touch screens. Names stay on show both in the list and on the stage.
 */
export function SupplierExplorer({ categories }: { categories: Category[] }) {
  const [active, setActive] = useState(0);
  const timer = useRef(0);
  const pending = useRef(-1);
  const list = useRef<HTMLUListElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const caption = useRef<HTMLParagraphElement>(null);
  const cat = categories[active];

  // the caption slides in with each new category
  useEffect(() => {
    const el = caption.current;
    if (!el || prefersReducedMotion()) return;
    const anim = animate(el, { opacity: [0, 1], y: [14, 0], duration: 800, delay: 450, ease: "out(4)" });
    return () => {
      anim.revert();
    };
  }, [active]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  // scrolling slides rows under the pointer (or the reading line): treat it as a hover
  useEffect(() => {
    const ul = list.current;
    if (!ul) return;
    let raf = 0;
    const desktop = window.matchMedia("(min-width: 1024px)");
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "mouse") pointer.current = { x: e.clientX, y: e.clientY };
    };
    const onLeave = () => (pointer.current = null);
    const check = () => {
      raf = 0;
      const box = ul.getBoundingClientRect();
      const p = pointer.current;
      const over = p !== null && p.x >= box.left && p.x <= box.right && p.y >= box.top && p.y <= box.bottom;
      // on phones the line sits below the stage riding at the top
      const below = desktop.matches ? 0 : (stage.current?.getBoundingClientRect().bottom ?? 0) + 40;
      const y = over ? p.y : Math.max(window.innerHeight * LINE, below);
      const rows = Array.from(ul.querySelectorAll<HTMLElement>(":scope > li"));
      const i = rows.findIndex((row) => {
        const r = row.getBoundingClientRect();
        return r.top <= y && r.bottom > y;
      });
      if (i < 0 || i === pending.current) return;
      pending.current = i;
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setActive(i), INTENT);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(check);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("scroll", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  const choose = (i: number) => {
    window.clearTimeout(timer.current);
    pending.current = i;
    setActive(i);
  };

  const intend = (i: number) => {
    if (i === pending.current) return;
    pending.current = i;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setActive(i), INTENT);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[1.15fr_1fr] lg:items-start lg:gap-12">
      {/* the stage stays beside the list; on phones it rides above it */}
      <div ref={stage} className="sticky top-[calc(var(--header-h)+0.75rem)] z-10 self-start lg:top-[calc(var(--header-h)+2rem)]">
        <div
          className="relative h-[22rem] overflow-hidden rounded-[2rem] shadow-[0_40px_90px_-50px_rgb(4_6_20/0.9)] ring-1 ring-white/10 transition-[background] duration-1000 sm:h-[26rem] lg:h-[min(640px,calc(100svh-var(--header-h)-4rem))]"
          style={{ background: `radial-gradient(ellipse at 50% 48%, color-mix(in srgb, ${cat.color} 22%, #222a5c) 0%, #1b2044 52%, #12152c 100%)` }}
        >
          <SupplierSystems className="absolute inset-0" categories={categories} active={active} />
          {/* caption: the category on stage */}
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
      </div>

      <ul
        ref={list}
        className="border-t border-white/10"
        onPointerLeave={() => {
          window.clearTimeout(timer.current);
          pending.current = -1;
        }}
      >
        {categories.map((c, i) => {
          const on = i === active;
          return (
            <li key={c.id} style={{ "--c": c.color } as CSSProperties}>
              <button
                type="button"
                aria-pressed={on}
                onPointerEnter={(e) => e.pointerType === "mouse" && intend(i)}
                onFocus={() => choose(i)}
                onClick={() => choose(i)}
                className={`relative w-full cursor-pointer border-b border-white/10 py-7 pl-5 pr-3 text-left transition-colors duration-500 sm:pl-7 ${on ? "bg-white/[0.04]" : "hover:bg-white/[0.02]"}`}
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
                  <span className={`font-display text-2xl font-bold tracking-tight transition-colors duration-500 sm:text-3xl ${on ? "text-white" : "text-white/55"}`}>
                    {c.label}
                  </span>
                  <span className={`text-base transition-colors duration-500 ${on ? "text-fog/80" : "text-fog/45"}`}>({c.full})</span>
                </span>
                {/* names stay put (no layout shift under the pointer); the chosen group brightens */}
                <span className="mt-4 flex flex-wrap gap-1.5">
                  {c.items.map((name) => (
                    <span
                      key={name}
                      className={`rounded-full border px-3 py-1 text-[0.85rem] transition-colors duration-500 ${
                        on ? "border-[color-mix(in_srgb,var(--c)_45%,transparent)] bg-[color-mix(in_srgb,var(--c)_10%,transparent)] text-white" : "border-white/10 text-white/50"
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
  );
}
