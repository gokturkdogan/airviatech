"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, Color, type Group, SRGBColorSpace } from "three";
import { prefersReducedMotion } from "@/components/motion/useInView";
import { seeded } from "./Career";
import SceneCanvas from "./SceneCanvas";

/*
 * A cloud of particles that sculpts one object per advanced feature (same
 * order as features.advanced.items) and swirls from one into the next:
 * magnifier, multi-city arcs, GDS funnel, network globe, price tiers, seat,
 * Möbius loop.
 */

const N = 4200;
const TAU = Math.PI * 2;
const VIEW_H = 2 * 14 * Math.tan((32 / 2) * (Math.PI / 180));
const MORPH = 0.75; // seconds per particle
const SPREAD = 0.25; // max start delay, seconds

// tuned for the dark stage: light bodies, glowing sky and coral accents
const NAVY = new Color("#c3ccf2");
const INDIGO = new Color("#8494e0");
const SKY = new Color("#5fc4e6");
const CORAL = new Color("#ff5a5f");

type Out = { pos: Float32Array; col: Float32Array };
type Rnd = () => number;
type Put = (i: number, x: number, y: number, z: number, c: Color) => void;

/** Point on the surface of an axis-aligned box. */
function boxPoint(r: Rnd, cx: number, cy: number, cz: number, w: number, h: number, d: number): [number, number, number] {
  const areas = [w * h, w * h, h * d, h * d, w * d, w * d];
  let pick = r() * areas.reduce((a, b) => a + b, 0);
  let face = 0;
  while (pick > areas[face]) pick -= areas[face++];
  const u = r() - 0.5;
  const v = r() - 0.5;
  const s = face % 2 ? -0.5 : 0.5;
  if (face < 2) return [cx + u * w, cy + v * h, cz + s * d];
  if (face < 4) return [cx + s * w, cy + u * h, cz + v * d];
  return [cx + u * w, cy + s * h, cz + v * d];
}

const SHAPES: ((r: Rnd, put: Put) => void)[] = [
  // Comprehensive flight search: a magnifier
  (r, put) => {
    const c = [-0.45, 0.45];
    for (let i = 0; i < N; i++) {
      const k = r();
      if (k < 0.55) {
        const a = r() * TAU;
        const b = r() * TAU;
        const R = 1.15 + 0.13 * Math.cos(b);
        put(i, c[0] + R * Math.cos(a), c[1] + R * Math.sin(a), 0.13 * Math.sin(b), NAVY);
      } else if (k < 0.7) {
        const a = r() * TAU;
        const rr = Math.sqrt(r()) * 1.0;
        put(i, c[0] + rr * Math.cos(a), c[1] + rr * Math.sin(a), (r() - 0.5) * 0.04, SKY);
      } else {
        const t = 1.28 + r() * 1.5;
        const a = r() * TAU;
        const d = [Math.SQRT1_2, -Math.SQRT1_2];
        const ox = Math.cos(a) * 0.15;
        put(i, c[0] + d[0] * t - d[1] * ox, c[1] + d[1] * t + d[0] * ox, Math.sin(a) * 0.15, CORAL);
      }
    }
  },
  // Multi-city bookings: cities joined by arcs
  (r, put) => {
    const nodes = [
      [-2, -0.7, 0.4],
      [-1, 0.5, -0.3],
      [0, -0.4, 0.5],
      [1, 0.7, -0.2],
      [2, -0.3, 0.3],
    ];
    for (let i = 0; i < N; i++) {
      const k = r();
      if (k < 0.22) {
        const n = nodes[Math.floor(r() * nodes.length)];
        const a = r() * TAU;
        const b = Math.acos(2 * r() - 1);
        const rr = 0.17 * Math.cbrt(r());
        put(i, n[0] + rr * Math.sin(b) * Math.cos(a), n[1] + rr * Math.cos(b), n[2] + rr * Math.sin(b) * Math.sin(a), CORAL);
      } else if (k < 0.8) {
        const leg = Math.floor(r() * (nodes.length - 1));
        const a = nodes[leg];
        const b = nodes[leg + 1];
        const t = r();
        const lift = Math.sin(Math.PI * t) * 0.9;
        const j = 0.03;
        put(i, a[0] + (b[0] - a[0]) * t + (r() - 0.5) * j, a[1] + (b[1] - a[1]) * t + lift + (r() - 0.5) * j, a[2] + (b[2] - a[2]) * t + (r() - 0.5) * j, SKY);
      } else {
        put(i, (r() - 0.5) * 5, -1.5 + (r() - 0.5) * 0.04, (r() - 0.5) * 2.4, INDIGO);
      }
    }
  },
  // Multi-IATA & multi-GDS: three sources funnelled into one channel
  (r, put) => {
    const src = [-1.35, 0, 1.35];
    for (let i = 0; i < N; i++) {
      const k = r();
      const s = src[Math.floor(r() * 3)];
      const a = r() * TAU;
      if (k < 0.3) {
        const rr = 0.48 + (r() - 0.5) * 0.06;
        put(i, s + rr * Math.cos(a), 1.35, rr * Math.sin(a), SKY);
      } else if (k < 0.8) {
        const t = r();
        const rr = 0.48 * (1 - t) + 0.16 * t;
        const x = s * (1 - t) * (1 - t);
        put(i, x + rr * Math.cos(a), 1.35 - t * 2.1, rr * Math.sin(a), NAVY);
      } else {
        const rr = 0.16;
        put(i, rr * Math.cos(a), -0.75 - r() * 0.9, rr * Math.sin(a), CORAL);
      }
    }
  },
  // Multiple airlines & PCCs: a network globe with orbits
  (r, put) => {
    for (let i = 0; i < N; i++) {
      const k = r();
      if (k < 0.5) {
        const y = 2 * r() - 1;
        const a = r() * TAU;
        const rr = Math.sqrt(1 - y * y);
        put(i, 1.2 * rr * Math.cos(a), 1.2 * y, 1.2 * rr * Math.sin(a), NAVY);
      } else if (k < 0.85) {
        const orbit = r() < 0.5 ? 0 : 1;
        const a = r() * TAU;
        const R = 1.95;
        const x = R * Math.cos(a);
        const z = R * Math.sin(a);
        const tilt = orbit ? 0.5 : -0.35;
        const spin = orbit ? 0.6 : -0.4;
        const y1 = -z * Math.sin(tilt);
        const z1 = z * Math.cos(tilt);
        put(i, x * Math.cos(spin) - y1 * Math.sin(spin), x * Math.sin(spin) + y1 * Math.cos(spin), z1, SKY);
      } else {
        const a = Math.floor(r() * 8) * (TAU / 8);
        const R = 1.95;
        const j = () => (r() - 0.5) * 0.18;
        put(i, R * Math.cos(a) * Math.cos(0.6) + j(), R * Math.cos(a) * Math.sin(0.6) + j(), R * Math.sin(a) * 0.6 + j(), CORAL);
      }
    }
  },
  // Package price selection: rising tiers, the chosen one in coral
  (r, put) => {
    const bars = [
      [-1.15, 0.9, INDIGO],
      [0, 1.6, SKY],
      [1.15, 2.4, CORAL],
    ] as const;
    for (let i = 0; i < N; i++) {
      const [x, h, c] = bars[Math.floor(r() * 3)];
      const [px, py, pz] = boxPoint(r, x, -1.3 + h / 2, 0, 0.75, h, 0.75);
      put(i, px, py, pz, c);
    }
  },
  // Class & seat selection: a seat
  (r, put) => {
    const parts: [number, number[], Color][] = [
      [0.28, [0, -0.25, 0.1, 1.5, 0.32, 1.3], SKY], // cushion
      [0.36, [0, 0.75, -0.6, 1.5, 1.7, 0.28], NAVY], // backrest
      [0.12, [-0.85, 0.05, 0, 0.18, 0.18, 1.2], INDIGO], // armrests
      [0.12, [0.85, 0.05, 0, 0.18, 0.18, 1.2], INDIGO],
      [0.12, [0, -1.0, 0.1, 0.3, 1.2, 0.3], CORAL], // pedestal
    ];
    for (let i = 0; i < N; i++) {
      let k = r();
      let part = parts[0];
      for (const p of parts) {
        part = p;
        if ((k -= p[0]) <= 0) break;
      }
      const [cx, cy, cz, w, h, d] = part[1];
      const [x, y, z] = boxPoint(r, cx, cy, cz, w, h, d);
      // the backrest reclines a little
      put(i, x, y, part === parts[1] ? z - (y - cy) * 0.18 : z, part[2]);
    }
  },
  // Changes, cancellations & refunds: a Möbius loop
  (r, put) => {
    const tmp = new Color();
    for (let i = 0; i < N; i++) {
      const u = r() * TAU;
      const v = (r() - 0.5) * 0.9;
      const R = 1.55;
      const x = (R + v * Math.cos(u / 2)) * Math.cos(u);
      const y = (R + v * Math.cos(u / 2)) * Math.sin(u);
      const z = v * Math.sin(u / 2);
      // laid back so the twist shows
      const tiltA = 1.05;
      put(i, x, y * Math.cos(tiltA) - z * Math.sin(tiltA), y * Math.sin(tiltA) + z * Math.cos(tiltA), tmp.copy(SKY).lerp(CORAL, (Math.cos(u) + 1) / 2));
    }
  },
];

function bake(): Out[] {
  return SHAPES.map((shape, s) => {
    const pos = new Float32Array(N * 3);
    const col = new Float32Array(N * 3);
    shape(seeded(101 + s * 17), (i, x, y, z, c) => {
      pos.set([x, y, z], i * 3);
      col.set([c.r, c.g, c.b], i * 3);
    });
    return { pos, col };
  });
}

/** Round sprite with a solid core and a short soft edge. */
function dotTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const x = c.getContext("2d")!;
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.55, "rgba(255,255,255,0.95)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

function Sculpture({ active }: { active: number }) {
  const { size, invalidate } = useThree();
  const reduced = useMemo(() => prefersReducedMotion(), []);
  const spin = useRef<Group>(null);
  const tilt = useRef<Group>(null);
  const pointer = useRef({ x: 0, y: 0 });
  const tex = useMemo(() => dotTexture(), []);
  const shapes = useMemo(() => bake(), []);

  const s = useMemo(() => {
    const rnd = seeded(7);
    const first = shapes[0];
    return {
      shape: -1,
      start: 0,
      from: new Float32Array(N * 3),
      fromCol: new Float32Array(N * 3),
      delay: Float32Array.from({ length: N }, () => rnd() * SPREAD),
      phase: Float32Array.from({ length: N }, () => rnd() * TAU),
      geo: (() => {
        const g = new BufferGeometry();
        // start as a loose cloud, so the first object assembles itself
        const pos = new Float32Array(N * 3);
        for (let i = 0; i < N * 3; i++) pos[i] = (rnd() - 0.5) * 7;
        g.setAttribute("position", new BufferAttribute(pos, 3));
        g.setAttribute("color", new BufferAttribute(first.col.slice(), 3));
        return g;
      })(),
    };
  }, [shapes]);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      pointer.current.x = e.clientX / window.innerWidth - 0.5;
      pointer.current.y = e.clientY / window.innerHeight - 0.5;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, []);
  useEffect(() => invalidate(), [active, invalidate]);

  const viewW = (VIEW_H * size.width) / size.height;
  const fit = Math.min(1.7, viewW / 5.6, VIEW_H / 5.1);

  useFrame((frame) => {
    const t = frame.clock.elapsedTime;
    const pos = s.geo.getAttribute("position") as BufferAttribute;
    const col = s.geo.getAttribute("color") as BufferAttribute;
    const P = pos.array as Float32Array;
    const C = col.array as Float32Array;

    // a new object: remember where every particle is and set off
    if (s.shape !== active) {
      s.from.set(P);
      s.fromCol.set(C);
      s.shape = active;
      s.start = t;
    }
    const to = shapes[active];
    const since = t - s.start;
    const done = reduced || since > MORPH + SPREAD;

    for (let i = 0; i < N; i++) {
      const o = i * 3;
      const k = done ? 1 : ease(Math.min(1, Math.max(0, (since - s.delay[i]) / MORPH)));
      // swirl out of the old shape and settle into the new one
      const swirl = done ? 0 : Math.sin(Math.PI * k) * 0.55;
      const ph = s.phase[i];
      const breathe = reduced ? 0 : Math.sin(t * 1.3 + ph) * 0.012;
      P[o] = s.from[o] + (to.pos[o] - s.from[o]) * k + Math.cos(ph + t * 2) * swirl + breathe;
      P[o + 1] = s.from[o + 1] + (to.pos[o + 1] - s.from[o + 1]) * k + Math.sin(ph * 1.3 + t * 2) * swirl + breathe;
      P[o + 2] = s.from[o + 2] + (to.pos[o + 2] - s.from[o + 2]) * k + Math.sin(ph + t * 1.7) * swirl;
      C[o] = s.fromCol[o] + (to.col[o] - s.fromCol[o]) * k;
      C[o + 1] = s.fromCol[o + 1] + (to.col[o + 1] - s.fromCol[o + 1]) * k;
      C[o + 2] = s.fromCol[o + 2] + (to.col[o + 2] - s.fromCol[o + 2]) * k;
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;

    if (spin.current && !reduced) spin.current.rotation.y = Math.sin(t * 0.25) * 0.55;
    const g = tilt.current;
    if (g) {
      g.rotation.x += (0.22 + pointer.current.y * 0.25 - g.rotation.x) * 0.05;
      g.rotation.z += (pointer.current.x * -0.1 - g.rotation.z) * 0.05;
    }
  });

  return (
    <group ref={tilt} scale={fit} rotation-x={0.22}>
      <group ref={spin}>
        <points geometry={s.geo}>
          <pointsMaterial map={tex} size={0.085} vertexColors transparent opacity={0.95} depthWrite={false} blending={AdditiveBlending} />
        </points>
      </group>
    </group>
  );
}

export default function FeaturesMorph({ className, active }: { className?: string; active: number }) {
  return (
    <SceneCanvas className={className} camera={{ position: [0, 0, 14], fov: 32 }}>
      <Sculpture active={active} />
    </SceneCanvas>
  );
}
