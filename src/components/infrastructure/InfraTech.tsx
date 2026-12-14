"use client";

import { useEffect, useRef, useState } from "react";
import { Reveal } from "@/components/motion/Reveal";
import { SectionHeading } from "@/components/sections/SectionHeading";
import { InfraCentre } from "@/components/three/scenes";
import { Rich } from "@/components/ui/Rich";

/** Hover intent (ms): passing over a row on the way to another doesn't trigger it. */
const INTENT = 120;
/** Reading line when the pointer isn't over the list, as a share of the viewport height. */
const LINE = 0.5;

type Item = { title: string; points: string[] };

/**
 * The technology advantages beside a live data centre. The advantage under the
 * pointer is shown on the racks, and scrolling moves it along: rows passing
 * under the pointer (or, with the pointer elsewhere, under a line at mid-screen)
 * take over just as a hover would. Tapping works on touch screens.
 * The last one shown stays until another takes over.
 */
export function InfraTech({
  eyebrow,
  title,
  text,
  lead,
  items,
}: {
  eyebrow: string;
  title: string;
  text: string;
  lead: string;
  items: Item[];
}) {
  const [active, setActive] = useState(0);
  const timer = useRef(0);
  // the row waiting out its hover intent; continuous scrolling must not keep restarting it
  const pending = useRef(-1);
  const list = useRef<HTMLUListElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  // last mouse position (null until the mouse moves)
  const pointer = useRef<{ x: number; y: number } | null>(null);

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
      // the mouse counts while it is over the list, wherever the scroll has put the list
      const box = ul.getBoundingClientRect();
      const p = pointer.current;
      const over = p !== null && p.x >= box.left && p.x <= box.right && p.y >= box.top && p.y <= box.bottom;
      // on phones the line sits below the data centre riding at the top
      const below = desktop.matches ? 0 : (stage.current?.getBoundingClientRect().bottom ?? 0) + 40;
      const y = over ? p.y : Math.max(window.innerHeight * LINE, below);
      const rows = Array.from(ul.querySelectorAll<HTMLElement>(":scope > li"));
      const i = rows.findIndex((row) => {
        const r = row.getBoundingClientRect();
        return r.top <= y && r.bottom > y;
      });
      if (i < 0) return;
      if (i === pending.current) return;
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
    <div className="container-x">
      <SectionHeading eyebrow={eyebrow} title={title} />
      <Reveal delay={120}>
        <p className="mt-6 max-w-3xl text-lg leading-relaxed text-fog/80">
          <Rich text={text} />
        </p>
        <p className="mt-3 max-w-3xl text-lg leading-relaxed text-fog/80">{lead}</p>
      </Reveal>

      <div className="mt-12 grid gap-6 lg:mt-16 lg:grid-cols-[1.05fr_1fr] lg:items-start lg:gap-14">
        {/* the data centre stays beside the list; on phones it rides above it */}
        <div ref={stage} className="sticky top-[calc(var(--header-h)+0.75rem)] z-10 self-start lg:top-[calc(var(--header-h)+2rem)]">
          <div className="relative h-60 overflow-hidden rounded-[2rem] bg-[radial-gradient(ellipse_at_50%_45%,#2a3470_0%,#1b2044_58%,#12152c_100%)] shadow-[0_40px_90px_-50px_rgb(4_6_20/0.9)] ring-1 ring-white/10 sm:h-80 lg:h-[520px]">
            <InfraCentre className="absolute inset-0" active={active} />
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
          {items.map((it, i) => {
            const on = i === active;
            return (
              <li key={it.title}>
                <button
                  type="button"
                  aria-pressed={on}
                  onPointerEnter={(e) => e.pointerType === "mouse" && intend(i)}
                  onFocus={() => choose(i)}
                  onClick={() => choose(i)}
                  className={`relative w-full cursor-pointer border-b border-white/10 py-6 pl-5 pr-3 text-left transition-colors duration-500 sm:pl-7 ${on ? "bg-white/[0.04]" : "hover:bg-white/[0.02]"}`}
                >
                  <span
                    aria-hidden="true"
                    className={`absolute left-0 top-1/2 w-[3px] -translate-y-1/2 rounded-full bg-coral transition-all duration-500 ${on ? "h-3/5 opacity-100" : "h-0 opacity-0"}`}
                  />
                  <span
                    className={`block font-display text-xl font-semibold tracking-tight transition-colors duration-500 sm:text-2xl ${on ? "text-white" : "text-white/55"}`}
                  >
                    {it.title}
                  </span>
                  {/* points stay put (no layout shift under the pointer); the chosen one brightens */}
                  {it.points.map((pt) => (
                    <span
                      key={pt}
                      className={`mt-3 flex gap-3 text-[0.95rem] leading-relaxed transition-colors duration-500 ${on ? "text-fog/85" : "text-fog/45"}`}
                    >
                      <span className={`mt-2.5 h-px w-4 shrink-0 transition-colors duration-500 ${on ? "bg-coral" : "bg-white/20"}`} />
                      <span>
                        <Rich text={pt} strongClassName={on ? "font-semibold text-white" : "font-semibold text-white/60"} />
                      </span>
                    </span>
                  ))}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
