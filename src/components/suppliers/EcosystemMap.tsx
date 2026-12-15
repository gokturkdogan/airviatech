"use client";

import { animate, onScroll } from "animejs";
import Image from "next/image";
import { useEffect, useRef } from "react";
import { prefersReducedMotion, useOnceInView } from "@/components/motion/useInView";

/**
 * The live page's ecosystem map, shown whole (no crop). It opens out of a
 * rounded window as it scrolls in, then a scan line sweeps across once.
 * Like the live page, it links to the full-size image.
 */
export function EcosystemMap({ src, alt, width, height }: { src: string; alt: string; width: number; height: number }) {
  const frame = useRef<HTMLAnchorElement>(null);
  const scan = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = frame.current;
    if (!el || prefersReducedMotion()) return;
    const reveal = animate(el, {
      clipPath: ["inset(10% 6% 10% 6% round 2rem)", "inset(0% 0% 0% 0% round 2rem)"],
      scale: [0.96, 1],
      ease: "out(3)",
      autoplay: onScroll({ target: el, enter: "end start", leave: "center center", sync: 0.4 }),
    });
    return () => {
      reveal.revert();
    };
  }, []);

  useOnceInView(
    frame,
    () => {
      const s = scan.current;
      if (!s || prefersReducedMotion()) return;
      const sweep = animate(s, { left: ["-20%", "110%"], opacity: [{ to: 1, duration: 300 }, { to: 1, duration: 1500 }, { to: 0, duration: 400 }], duration: 2200, delay: 500, ease: "inOut(2)" });
      return () => {
        sweep.revert();
      };
    },
    { rootMargin: "0px 0px -35% 0px" },
  );

  return (
    <a
      ref={frame}
      href={src}
      target="_blank"
      rel="noopener"
      className="group relative block overflow-hidden rounded-[2rem] bg-white shadow-[0_50px_120px_-60px_rgb(103_186_213/0.55)] ring-1 ring-white/10"
    >
      <Image
        src={src}
        alt={alt}
        width={width}
        height={height}
        sizes="(min-width: 1280px) 1280px, 100vw"
        className="h-auto w-full transition-transform duration-[1400ms] ease-out group-hover:scale-[1.015]"
      />
      <span
        ref={scan}
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-[-20%] w-[18%] bg-[linear-gradient(90deg,transparent,rgb(103_186_213/0.35),rgb(255_90_95/0.18),transparent)] opacity-0"
      />
    </a>
  );
}
