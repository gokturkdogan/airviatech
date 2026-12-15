"use client";

import { animate, stagger } from "animejs";
import Image from "next/image";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from "react";
import { prefersReducedMotion, useOnceInView } from "@/components/motion/useInView";
import { SupplierSystems } from "@/components/three/scenes";

/** A logo image, 320px tall: symbols sit in a 520px frame, wordmarks in a wider one with 60px either side. */
type Logo = { src: string; width: number };
type Category = { id: string; label: string; full: string; items: string[]; logos: (Logo | null)[]; color: string };

const LOGO_H = 38; // px the 320px-tall logo images are drawn at

/** Width of a badge's logo box: symbols are cropped to their mark, wordmarks keep their full width. */
const logoBox = (l: Logo) => (l.width <= 520 ? 40 : Math.round(((l.width - 120) * LOGO_H) / 320) + 10);

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

/** Monogram for a supplier without a logo: "EnUygun" → EU, "KLM" → KLM, "Satrap" → SA. */
function initials(name: string) {
  if (/^[A-Z]{2,4}$/.test(name)) return name;
  const caps = name.match(/[A-ZÇĞİÖŞÜ0-9]/g) ?? [];
  return (caps.length >= 2 ? caps.slice(0, 2).join("") : name.slice(0, 2)).toUpperCase();
}

/**
 * Every supplier category in its own section, in the page's normal flow on a
 * white field, the orbit stage alternating left and right. Each stage stays
 * folded into the core until its section is in view, then bursts out;
 * scrolling past winds its orbits on, and pointing at a badge brings that
 * supplier forward in the stage.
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
    <div ref={wrap} className="tone-light divide-y divide-ink-700" style={{ background: "#ffffff" }}>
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
  const [revealed, setRevealed] = useState(false);
  const [focus, setFocus] = useState(-1);
  const one = useMemo(() => [c], [c]);
  useEffect(() => register(progress), [register]);

  // entrance: the stage slides in from its own side, the copy and badges follow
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
      // --ct: the category colour deepened for text on white
      style={{ "--c": c.color, "--ct": `color-mix(in srgb, ${c.color} 60%, #1b2044)` } as CSSProperties}
      className="py-14 sm:py-16 lg:py-20"
    >
      <div className="container-x grid items-center gap-6 sm:gap-8 lg:grid-cols-2 lg:gap-12">
        {/* stage */}
        <div
          ref={stage}
          className={`tone-dark relative aspect-[5/4] overflow-hidden rounded-3xl shadow-[0_30px_70px_-40px_rgb(18_21_44/0.75)] sm:aspect-[16/11] ${flip ? "lg:order-last" : ""}`}
          style={{ background: `radial-gradient(ellipse at 50% 48%, color-mix(in srgb, ${c.color} 22%, #222a5c) 0%, #1b2044 52%, #12152c 100%)` }}
        >
          <SupplierSystems className="absolute inset-0" categories={one} active={0} scroll={progress} revealed={revealed} focus={focus} />
        </div>

        {/* copy */}
        <div ref={copy} data-copy>
          <p data-rise className="flex items-center gap-2.5">
            <span className="size-2 rounded-full" style={{ background: c.color, boxShadow: `0 0 10px 1px ${c.color}` }} />
            <span className="text-sm font-medium tracking-[0.02em] text-[var(--ct)]">{c.full}</span>
          </p>
          <h3 id={`sup-${c.id}`} data-rise className="mt-2 font-display text-4xl font-bold tracking-tight text-white sm:text-5xl">
            {c.label}
          </h3>
          <span data-rise aria-hidden="true" className="mt-4 block h-px max-w-sm bg-ink-700">
            <span data-bar className="block h-full origin-left" style={{ background: c.color, transform: "scaleX(0)" }} />
          </span>
          <ul className="mt-5 flex flex-wrap gap-2">
            {c.items.map((name, k) => {
              const logo = c.logos[k];
              return (
                <li key={name} data-chip>
                  <button
                    type="button"
                    aria-pressed={focus === k}
                    onPointerEnter={(e) => e.pointerType === "mouse" && setFocus(k)}
                    onPointerLeave={(e) => e.pointerType === "mouse" && setFocus((f) => (f === k ? -1 : f))}
                    onFocus={() => setFocus(k)}
                    onBlur={() => setFocus((f) => (f === k ? -1 : f))}
                    onClick={() => setFocus(k)}
                    className={`flex cursor-pointer items-center gap-2 rounded-xl border bg-ink-850 py-1 pl-1 pr-3 text-[0.85rem] font-medium text-white shadow-[0_8px_20px_-16px_rgb(27_32_68/0.45)] transition-[border-color,box-shadow,translate] duration-300 hover:-translate-y-0.5 hover:border-[color-mix(in_srgb,var(--c)_75%,transparent)] hover:shadow-[0_12px_24px_-14px_color-mix(in_srgb,var(--c)_80%,transparent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ct)] sm:text-sm ${focus === k ? "border-[color-mix(in_srgb,var(--c)_75%,transparent)]" : "border-ink-700"}`}
                  >
                    <span
                      aria-hidden="true"
                      className="flex h-8 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[color-mix(in_srgb,var(--c)_16%,#fff)]"
                      style={{ width: logo ? logoBox(logo) : 40 }}
                    >
                      {logo ? (
                        <Image
                          src={logo.src}
                          alt=""
                          width={logo.width}
                          height={320}
                          sizes={`${Math.round((logo.width * LOGO_H) / 320)}px`}
                          className="logo-mono w-auto max-w-none"
                          style={{ height: LOGO_H }}
                        />
                      ) : (
                        <span className="text-[11px] font-bold tracking-tight text-[var(--ct)]">{initials(name)}</span>
                      )}
                    </span>
                    {name}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}
