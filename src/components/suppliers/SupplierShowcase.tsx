"use client";

import { animate, stagger } from "animejs";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from "react";
import { prefersReducedMotion, useOnceInView } from "@/components/motion/useInView";
import { SupplierSystems } from "@/components/three/scenes";

type Category = { id: string; label: string; full: string; items: string[]; color: string };

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

/**
 * Every supplier category in its own section, in the page's normal flow,
 * the orbit stage alternating left and right. Each stage mounts as its section
 * nears the viewport, stays folded into the core until it is in view, then
 * bursts out; scrolling past winds its orbits on.
 */
export function SupplierShowcase({ categories }: { categories: Category[] }) {
  const wrap = useRef<HTMLDivElement>(null);
  // each section's scroll progress ref, registered by the section itself
  const progress = useRef<RefObject<number>[]>([]);

  // one scroll loop for every section: read all rects first, then write
  useEffect(() => {
    const root = wrap.current;
    if (!root) return;
    const sections = Array.from(root.querySelectorAll<HTMLElement>("[data-sup]"));
    const bars = sections.map((s) => s.querySelector<HTMLElement>("[data-bar]"));
    const copies = sections.map((s) => s.querySelector<HTMLElement>("[data-copy]"));
    const last = sections.map(() => -1);
    const p = new Float32Array(sections.length);
    const still = prefersReducedMotion();
    let raf = 0;
    const update = () => {
      raf = 0;
      const vh = window.innerHeight;
      for (let i = 0; i < sections.length; i++) {
        const r = sections[i].getBoundingClientRect();
        p[i] = clamp((vh - r.top) / (vh + r.height), 0, 0.999);
      }
      for (let i = 0; i < sections.length; i++) {
        const ref = progress.current[i];
        if (ref) ref.current = p[i];
        if (Math.abs(p[i] - last[i]) < 0.0005) continue; // off screen or unchanged
        last[i] = p[i];
        const bar = bars[i];
        if (bar) bar.style.transform = `scaleX(${clamp(p[i] * 1.8 - 0.35, 0, 1).toFixed(3)})`;
        const copy = copies[i];
        if (copy && !still) copy.style.translate = `0 ${((0.5 - p[i]) * 32).toFixed(1)}px`;
      }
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
  }, [categories]);

  return (
    <div ref={wrap} className="flex flex-col gap-14 sm:gap-16 lg:gap-20">
      {categories.map((c, i) => (
        <CategorySection
          key={c.id}
          category={c}
          flip={i % 2 === 1}
          register={(ref) => {
            progress.current[i] = ref;
          }}
        />
      ))}
    </div>
  );
}

function CategorySection({
  category: c,
  flip,
  register,
}: {
  category: Category;
  flip: boolean;
  register: (progress: RefObject<number>) => void;
}) {
  const root = useRef<HTMLElement>(null);
  const progress = useRef(0); // 0..1 while the section crosses the viewport, read by the stage every frame
  const stage = useRef<HTMLDivElement>(null);
  const copy = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const one = useMemo(() => [c], [c]);
  useEffect(() => register(progress), [register]);

  // the WebGL stage only mounts once its section is getting close
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          setMounted(true);
        }
      },
      { rootMargin: "500px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // entrance: the stage slides in from its own side, the copy and names follow
  useOnceInView(
    root,
    () => {
      setRevealed(true);
      const s = stage.current;
      const t = copy.current;
      if (!s || !t || prefersReducedMotion()) return;
      const side = flip ? 1 : -1;
      const anims = [
        animate(s, { opacity: [0, 1], x: [side * 56, 0], scale: [0.95, 1], duration: 1200, ease: "out(4)" }),
        animate(t.querySelectorAll("[data-rise]"), {
          opacity: [0, 1],
          y: [20, 0],
          duration: 900,
          delay: stagger(90, { start: 150 }),
          ease: "out(4)",
        }),
        animate(t.querySelectorAll("[data-chip]"), {
          opacity: [0, 1],
          y: [10, 0],
          duration: 600,
          delay: stagger(30, { start: 450 }),
          ease: "out(3)",
        }),
      ];
      return () => anims.forEach((a) => a.revert());
    },
    { rootMargin: "0px 0px -15% 0px" },
  );

  return (
    <section
      ref={root}
      data-sup
      aria-labelledby={`sup-${c.id}`}
      style={{ "--c": c.color } as CSSProperties}
      className="grid items-center gap-6 sm:gap-8 lg:grid-cols-2 lg:gap-12"
    >
      {/* stage */}
      <div
        ref={stage}
        className={`relative aspect-[5/4] overflow-hidden rounded-3xl shadow-[0_30px_70px_-45px_rgb(4_6_20/0.9)] ring-1 ring-white/10 sm:aspect-[16/11] ${flip ? "lg:order-last" : ""}`}
        style={{ background: `radial-gradient(ellipse at 50% 48%, color-mix(in srgb, ${c.color} 22%, #222a5c) 0%, #1b2044 52%, #12152c 100%)` }}
      >
        {mounted && <SupplierSystems className="absolute inset-0" categories={one} active={0} scroll={progress} revealed={revealed} />}
      </div>

      {/* copy */}
      <div ref={copy} data-copy>
        <p data-rise className="flex items-center gap-2.5">
          <span className="size-2 rounded-full" style={{ background: c.color, boxShadow: `0 0 12px 2px ${c.color}` }} />
          <span className="text-sm font-medium tracking-[0.02em]" style={{ color: c.color }}>
            {c.full}
          </span>
        </p>
        <h3 id={`sup-${c.id}`} data-rise className="mt-2 font-display text-4xl font-bold tracking-tight text-white sm:text-5xl">
          {c.label}
        </h3>
        <span data-rise aria-hidden="true" className="mt-4 block h-px max-w-sm bg-white/10">
          <span data-bar className="block h-full origin-left" style={{ background: c.color, transform: "scaleX(0)" }} />
        </span>
        <ul className="mt-5 flex flex-wrap gap-1.5">
          {c.items.map((name) => (
            <li
              key={name}
              data-chip
              className="rounded-full border border-[color-mix(in_srgb,var(--c)_40%,transparent)] bg-[color-mix(in_srgb,var(--c)_8%,transparent)] px-2.5 py-0.5 text-[0.8rem] text-white transition-colors duration-300 hover:bg-[color-mix(in_srgb,var(--c)_20%,transparent)] sm:text-[0.85rem]"
            >
              {name}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
