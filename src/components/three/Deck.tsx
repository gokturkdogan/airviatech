"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  Euler,
  type Group,
  type InstancedMesh,
  Line,
  LineBasicMaterial,
  LineDashedMaterial,
  LineSegments,
  Matrix4,
  Quaternion,
  SRGBColorSpace,
  Vector3,
} from "three";
import { prefersReducedMotion } from "@/components/motion/useInView";
import SceneCanvas from "./SceneCanvas";

/*
 * One deck of fare cards that re-forms for each advanced feature (same order
 * as features.advanced.items): a search carousel, a multi-city chain, stacked
 * GDS layers, an airline/PCC hub, a fan of packages, a seat map and a
 * change/refund loop. Cards glide between formations one after another.
 */

const N = 21;
const TAU = Math.PI * 2;
const VIEW_H = 2 * 14 * Math.tan((32 / 2) * (Math.PI / 180));

// the card texture is neutral grey; these tints give it its colour
const DIM = new Color(0.32, 0.36, 0.6);
const BASE = new Color(0.62, 0.72, 1.35);
const HOT = new Color(1.75, 0.55, 0.58);
const COOL = new Color(0.55, 1.25, 1.5);

const hash = (i: number) => {
  const x = Math.sin(i * 127.1) * 43758.5453;
  return x - Math.floor(x);
};

/** A fare card drawn once: carrier mark, route with a plane, times and a price. */
function cardTexture() {
  const W = 512;
  const H = 320;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const x = c.getContext("2d")!;
  const round = (l: number, t: number, w: number, h: number, r: number) => {
    x.beginPath();
    x.roundRect(l, t, w, h, r);
  };
  round(4, 4, W - 8, H - 8, 34);
  const g = x.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, "#7a7f97");
  g.addColorStop(1, "#555a72");
  x.fillStyle = g;
  x.fill();
  x.lineWidth = 4;
  x.strokeStyle = "rgba(255,255,255,0.6)";
  x.stroke();
  // carrier + flight
  x.fillStyle = "rgba(255,255,255,0.85)";
  x.beginPath();
  x.arc(62, 62, 24, 0, TAU);
  x.fill();
  x.fillStyle = "rgba(255,255,255,0.9)";
  round(102, 44, 150, 16, 8);
  x.fill();
  x.fillStyle = "rgba(255,255,255,0.4)";
  round(102, 70, 96, 12, 6);
  x.fill();
  // route
  x.setLineDash([10, 10]);
  x.strokeStyle = "rgba(255,255,255,0.55)";
  x.lineWidth = 4;
  x.beginPath();
  x.moveTo(52, 176);
  x.lineTo(318, 176);
  x.stroke();
  x.setLineDash([]);
  x.fillStyle = "#ffffff";
  for (const px of [52, 318]) {
    x.beginPath();
    x.arc(px, 176, 9, 0, TAU);
    x.fill();
  }
  x.fillStyle = "#ffffff";
  x.beginPath();
  x.moveTo(206, 176);
  x.lineTo(172, 160);
  x.lineTo(178, 176);
  x.lineTo(172, 192);
  x.closePath();
  x.fill();
  x.fillStyle = "rgba(255,255,255,0.75)";
  round(32, 210, 70, 14, 7);
  x.fill();
  round(268, 210, 70, 14, 7);
  x.fill();
  // stub + price
  x.setLineDash([8, 9]);
  x.strokeStyle = "rgba(255,255,255,0.3)";
  x.beginPath();
  x.moveTo(362, 30);
  x.lineTo(362, H - 30);
  x.stroke();
  x.setLineDash([]);
  x.fillStyle = "#ffffff";
  round(388, 150, 94, 30, 15);
  x.fill();
  x.fillStyle = "rgba(255,255,255,0.4)";
  round(388, 196, 70, 12, 6);
  x.fill();
  round(388, 56, 56, 12, 6);
  x.fill();
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

type Pose = { p: Vector3; r: Euler; s: number; c: Color };

/** Where card i sits in formation f at time t. */
function pose(f: number, i: number, t: number, o: Pose) {
  o.r.set(0, 0, 0, "XYZ");
  o.s = 1;
  o.c = BASE;
  // spare cards fold away into the centre until a formation needs them
  const park = () => {
    o.p.set(0, 0, -2);
    o.s = 0.001;
    o.c = DIM;
  };

  switch (f) {
    // Comprehensive flight search: a carousel of results, the best one pulled out
    case 0: {
      if (i === N - 1) {
        o.p.set(0, Math.sin(t * 1.1) * 0.12, 3.1);
        o.r.set(-0.05, Math.sin(t * 0.6) * 0.18, 0);
        o.s = 1.3;
        o.c = HOT;
        return;
      }
      const a = (i / (N - 1)) * TAU + t * 0.28;
      const row = (i % 3) - 1;
      o.p.set(Math.sin(a) * 3.9, row * 1.25, Math.cos(a) * 3.9 - 2.8);
      o.r.set(0, a, 0);
      o.s = 0.82;
      o.c = (Math.cos(a) + 1) / 2 > 0.55 ? BASE : DIM;
      return;
    }
    // Multi-city bookings: a chain of legs; the live leg lights up
    case 1: {
      if (i < 5) {
        o.p.set(-3.4 + i * 1.7, i % 2 ? 1.05 : -0.95, i * 0.15);
        o.r.set(0, -0.28, (i % 2 ? -1 : 1) * 0.05);
        o.s = 0.95;
        o.c = Math.floor(t * 0.7) % 5 === i ? HOT : BASE;
        return;
      }
      park();
      return;
    }
    // Multi-IATA & multi-GDS: three source layers breathing in and out
    case 2: {
      if (i < 18) {
        const layer = Math.floor(i / 6);
        const k = i % 6;
        const gap = 1.25 + Math.sin(t * 1.3) * 0.3;
        const spin = t * 0.25;
        const lx = ((k % 3) - 1) * 1.75;
        const lz = (Math.floor(k / 3) - 0.5) * 1.15;
        o.p.set(lx * Math.cos(spin) + lz * Math.sin(spin), (layer - 1) * gap, -lx * Math.sin(spin) + lz * Math.cos(spin));
        // laid back, then turned about the vertical with the stack
        o.r.set(-Math.PI / 2 + 0.9, spin, 0, "YXZ");
        o.s = 0.9;
        o.c = layer === 0 ? COOL : layer === 2 ? HOT : BASE;
        return;
      }
      park();
      return;
    }
    // Multiple airlines & PCCs: one account at the centre, connections around it
    case 3: {
      if (i === 0) {
        o.p.set(0, 0, 0.6);
        o.s = 1.1;
        o.c = HOT;
        return;
      }
      if (i <= 12) {
        const a = ((i - 1) / 12) * TAU + t * 0.18;
        o.p.set(Math.cos(a) * 3.9, Math.sin(a) * 2.7, 0);
        o.r.set(0, -Math.cos(a) * 0.35, 0);
        o.s = 0.6;
        o.c = Math.floor(t * 1.4) % 12 === i - 1 ? COOL : BASE;
        return;
      }
      const a = ((i - 13) / 8) * TAU - t * 0.1;
      o.p.set(Math.cos(a) * 4.9, Math.sin(a) * 3.3, -2.5);
      o.s = 0.42;
      o.c = DIM;
      return;
    }
    // Package price selection: a hand of fares, one picked at a time
    case 4: {
      if (i < 7) {
        const k = i - 3;
        const pick = Math.floor(t * 0.55) % 7 === i;
        const a = k * 0.17;
        o.p.set(Math.sin(a) * 6, Math.cos(a) * 6 - 6.6 + (pick ? 1.1 : 0), i * 0.06 + (pick ? 0.8 : 0));
        o.r.set(0, 0, -a);
        o.s = pick ? 1.15 : 1;
        o.c = pick ? HOT : BASE;
        return;
      }
      park();
      return;
    }
    // Class & seat selection: the deck folds into a seat map
    case 5: {
      if (i < 16) {
        const col = i % 4;
        const row = Math.floor(i / 4);
        o.p.set([-1.95, -1.05, 1.05, 1.95][col], -1.9 + row * 0.95, 0);
        o.r.set(-0.55, 0, 0);
        o.s = 0.48;
        o.c = Math.sin(t * 0.9 + hash(i) * 30) > 0.45 ? HOT : BASE;
        return;
      }
      if (i < 20) {
        const k = i - 16;
        o.p.set([-1.7, -0.7, 0.7, 1.7][k], 2.25, 0.1);
        o.r.set(-0.55, 0, 0);
        o.s = 0.62;
        o.c = COOL;
        return;
      }
      park();
      return;
    }
    // Changes, cancellations & refunds: a ticket flipping inside its loop
    default: {
      if (i === 0) {
        o.p.set(0, 0, 0.6);
        o.r.set(0, t * 1.5, 0);
        o.s = 1.2;
        o.c = HOT;
        return;
      }
      if (i <= 3) {
        const a = t * 0.9 + ((i - 1) / 3) * TAU;
        o.p.set(Math.cos(a) * 3.3, Math.sin(a) * 2, Math.sin(a) * 0.8);
        o.r.set(0, 0, a + Math.PI / 2);
        o.s = 0.55;
        o.c = i === 1 ? COOL : BASE;
        return;
      }
      park();
    }
  }
}

function DeckRig({ active }: { active: number }) {
  const { size, invalidate } = useThree();
  const reduced = useMemo(() => prefersReducedMotion(), []);
  const rig = useRef<Group>(null);
  const cards = useRef<InstancedMesh>(null);
  const pointer = useRef({ x: 0, y: 0 });
  const tex = useMemo(() => cardTexture(), []);

  const state = useMemo(
    () => ({
      p: Array.from({ length: N }, (_, i) => new Vector3((i % 7) - 3, Math.floor(i / 7) - 1, -6)),
      q: Array.from({ length: N }, () => new Quaternion()),
      s: new Float32Array(N).fill(0.01),
      c: Array.from({ length: N }, () => DIM.clone()),
    }),
    [],
  );
  const tmp = useMemo(
    () => ({ pose: { p: new Vector3(), r: new Euler(), s: 1, c: BASE } as Pose, q: new Quaternion(), m: new Matrix4(), sc: new Vector3() }),
    [],
  );

  // connectors: the multi-city chain, the hub's spokes, the refund loop
  const chain = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(5 * 3), 3));
    return new Line(g, new LineBasicMaterial({ color: "#ff8a8d", transparent: true, opacity: 0 }));
  }, []);
  const spokes = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(12 * 6), 3));
    return new LineSegments(g, new LineBasicMaterial({ color: "#67bad5", transparent: true, opacity: 0 }));
  }, []);
  const loop = useMemo(() => {
    const pts: number[] = [];
    for (let k = 0; k <= 96; k++) {
      const a = (k / 96) * TAU;
      pts.push(Math.cos(a) * 3.3, Math.sin(a) * 2, Math.sin(a) * 0.8);
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(pts), 3));
    const l = new Line(g, new LineDashedMaterial({ color: "#9fd6e8", dashSize: 0.14, gapSize: 0.12, transparent: true, opacity: 0 }));
    l.computeLineDistances();
    return l;
  }, []);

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
  const s = Math.min(1.25, viewW / 9.8, VIEW_H / 6.7);

  useFrame((frame) => {
    const t = frame.clock.elapsedTime;
    const g = rig.current;
    if (g) {
      g.rotation.y += (pointer.current.x * 0.35 - g.rotation.y) * 0.05;
      g.rotation.x += (pointer.current.y * 0.2 - g.rotation.x) * 0.05;
    }

    const mesh = cards.current;
    if (!mesh) return;
    for (let i = 0; i < N; i++) {
      pose(active, i, t, tmp.pose);
      // cards leave one after another, so a change of formation ripples through the deck
      const k = reduced ? 1 : 0.09 + hash(i + 3) * 0.05;
      state.p[i].lerp(tmp.pose.p, k);
      tmp.q.setFromEuler(tmp.pose.r);
      state.q[i].slerp(tmp.q, k);
      state.s[i] += (tmp.pose.s - state.s[i]) * k;
      state.c[i].lerp(tmp.pose.c, reduced ? 1 : 0.14);
      tmp.m.compose(state.p[i], state.q[i], tmp.sc.setScalar(state.s[i]));
      mesh.setMatrixAt(i, tmp.m);
      mesh.setColorAt(i, state.c[i]);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;

    const fade = (m: LineBasicMaterial | LineDashedMaterial, on: boolean, max: number) => {
      m.opacity += ((on ? max : 0) - m.opacity) * (reduced ? 1 : 0.14);
    };
    const ca = chain.geometry.getAttribute("position") as BufferAttribute;
    for (let k = 0; k < 5; k++) ca.setXYZ(k, state.p[k].x, state.p[k].y, state.p[k].z - 0.05);
    ca.needsUpdate = true;
    fade(chain.material as LineBasicMaterial, active === 1, 0.8);
    const sa = spokes.geometry.getAttribute("position") as BufferAttribute;
    for (let k = 0; k < 12; k++) {
      sa.setXYZ(k * 2, state.p[0].x, state.p[0].y, state.p[0].z - 0.1);
      sa.setXYZ(k * 2 + 1, state.p[k + 1].x, state.p[k + 1].y, state.p[k + 1].z);
    }
    sa.needsUpdate = true;
    fade(spokes.material as LineBasicMaterial, active === 3, 0.45);
    fade(loop.material as LineDashedMaterial, active === 6, 0.6);
  });

  return (
    <group ref={rig} scale={s}>
      <primitive object={loop} />
      <primitive object={spokes} />
      <primitive object={chain} />
      <instancedMesh ref={cards} args={[undefined, undefined, N]}>
        <planeGeometry args={[1.6, 1]} />
        <meshBasicMaterial map={tex} side={DoubleSide} alphaTest={0.5} />
      </instancedMesh>
    </group>
  );
}

export default function FeaturesDeck({ className, active }: { className?: string; active: number }) {
  return (
    <SceneCanvas className={className} camera={{ position: [0, 0, 14], fov: 32 }}>
      <DeckRig active={active} />
    </SceneCanvas>
  );
}
