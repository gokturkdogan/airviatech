"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, type RefObject } from "react";
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  type Group,
  Line,
  LineBasicMaterial,
  type Mesh,
  type MeshBasicMaterial,
  type Points,
  Vector3,
} from "three";
import { prefersReducedMotion } from "@/components/motion/useInView";
import { Airliner } from "./Airliner";
import { AvtJet } from "./AvtJet";
import { makeDotTexture } from "./Career";
import SceneCanvas from "./SceneCanvas";
import { Contrails, Lights } from "./Sky";

export type OrbitCategory = { id: string; label: string; items: string[]; color: string };

const TAU = Math.PI * 2;
const VIEW_H = 2 * 14 * Math.tan((32 / 2) * (Math.PI / 180));
const SEGMENTS = 160;
const PACKETS = 72;
const DUST = 420;
const WHITE = new Color("#ffffff");

const hash = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const climb = () => Math.min(1, window.scrollY / Math.max(1, window.innerHeight));
const easeOut = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);

function usePointer() {
  const pointer = useRef({ x: 0, y: 0 });
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      pointer.current.x = e.clientX / window.innerWidth - 0.5;
      pointer.current.y = e.clientY / window.innerHeight - 0.5;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, []);
  return pointer;
}

/** One tilted orbit per supplier category, wider for the bigger groups. */
function orbitsFor(categories: OrbitCategory[]) {
  return categories.map((c, i) => ({
    ...c,
    color: new Color(c.color),
    radius: 1.55 + i * 0.62,
    tiltX: 0.95 + (i % 2 ? 0.14 : -0.08) + i * 0.035,
    tiltZ: (i - 2) * 0.17,
    speed: (0.11 - i * 0.012) * (i % 2 ? -1 : 1),
    phase: hash(i + 11) * TAU,
  }));
}
type Orbit = ReturnType<typeof orbitsFor>[number];

/** Position on a tilted orbit at angle `a`, in the ecosystem's local frame. */
function onOrbit(o: Orbit, a: number, out: Vector3) {
  out.set(Math.cos(a) * o.radius, 0, Math.sin(a) * o.radius);
  // tilt about X, then about Z
  const y = out.y * Math.cos(o.tiltX) - out.z * Math.sin(o.tiltX);
  const z = out.y * Math.sin(o.tiltX) + out.z * Math.cos(o.tiltX);
  const x2 = out.x * Math.cos(o.tiltZ) - y * Math.sin(o.tiltZ);
  const y2 = out.x * Math.sin(o.tiltZ) + y * Math.cos(o.tiltZ);
  return out.set(x2, y2, z);
}

function Ecosystem({ categories, labels }: { categories: OrbitCategory[]; labels: RefObject<(HTMLDivElement | null)[]> }) {
  const { size, camera } = useThree();
  const pointer = usePointer();
  const reduced = useMemo(() => prefersReducedMotion(), []);
  const tex = useMemo(() => makeDotTexture(), []);
  const orbits = useMemo(() => orbitsFor(categories), [categories]);

  const root = useRef<Group>(null);
  const system = useRef<Group>(null);
  const core = useRef<Mesh>(null);
  const halo = useRef<Mesh>(null);
  const shell = useRef<Mesh>(null);
  const nodes = useRef<Points>(null);
  const packets = useRef<Points>(null);
  const dust = useRef<Points>(null);
  const jet = useRef<Group>(null);
  const jetBank = useRef<Group>(null);

  // orbit outlines
  const rings = useMemo(
    () =>
      orbits.map((o) => {
        const pos = new Float32Array((SEGMENTS + 1) * 3);
        const v = new Vector3();
        for (let k = 0; k <= SEGMENTS; k++) {
          onOrbit(o, (k / SEGMENTS) * TAU, v);
          pos.set([v.x, v.y, v.z], k * 3);
        }
        const g = new BufferGeometry();
        g.setAttribute("position", new BufferAttribute(pos, 3));
        g.setDrawRange(0, 0);
        const m = new LineBasicMaterial({ color: o.color, transparent: true, opacity: 0.5, blending: AdditiveBlending, depthWrite: false });
        return new Line(g, m);
      }),
    [orbits],
  );
  useEffect(
    () => () =>
      rings.forEach((l) => {
        l.geometry.dispose();
        (l.material as LineBasicMaterial).dispose();
      }),
    [rings],
  );

  // every supplier is a light riding its category's orbit
  const nodeList = useMemo(
    () => orbits.flatMap((o, oi) => o.items.map((_, k) => ({ orbit: oi, offset: (k / o.items.length) * TAU }))),
    [orbits],
  );
  const nodeGeo = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(nodeList.length * 3), 3));
    const col = new Float32Array(nodeList.length * 3);
    nodeList.forEach((n, i) => col.set([orbits[n.orbit].color.r, orbits[n.orbit].color.g, orbits[n.orbit].color.b], i * 3));
    g.setAttribute("color", new BufferAttribute(col, 3));
    return g;
  }, [nodeList, orbits]);

  // packets: content flows in from a supplier, the unified answer flows back out in white
  const packetGeo = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(PACKETS * 3), 3));
    g.setAttribute("color", new BufferAttribute(new Float32Array(PACKETS * 3), 3));
    return g;
  }, []);

  const dustGeo = useMemo(() => {
    const pos = new Float32Array(DUST * 3);
    for (let i = 0; i < DUST; i++) {
      const r = 3 + hash(i) * 9;
      const a = hash(i + 1) * TAU;
      const b = (hash(i + 2) - 0.5) * Math.PI;
      pos.set([Math.cos(a) * Math.cos(b) * r, Math.sin(b) * r * 0.6, Math.sin(a) * Math.cos(b) * r - 2], i * 3);
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(pos, 3));
    return g;
  }, []);

  const desktop = size.width >= 1024;
  const viewW = (VIEW_H * size.width) / size.height;
  const layout = desktop
    ? { x: viewW * 0.27, y: -0.15, s: Math.min(0.95, viewW / 14.5) }
    : { x: 0, y: VIEW_H * (0.5 - 250 / size.height), s: Math.min(0.62, viewW / 9.4) };

  const v = useMemo(() => new Vector3(), []);
  const w = useMemo(() => new Vector3(), []);
  const c = useMemo(() => new Color(), []);

  useFrame((state) => {
    const t = reduced ? 6 : state.clock.elapsedTime;
    const p = climb();
    const enter = easeOut(t / 2.6);

    const r = root.current;
    if (r) {
      r.position.set(layout.x + pointer.current.x * 0.35, layout.y + p * 2.2 - pointer.current.y * 0.2, 0);
      r.scale.setScalar(layout.s * (0.82 + enter * 0.18));
    }
    const s = system.current;
    if (s) {
      s.rotation.x = 0.1 + pointer.current.y * 0.12 + p * 0.35;
      s.rotation.y = -0.35 + pointer.current.x * 0.25 + Math.sin(t * 0.07) * 0.08;
    }

    // core breathes; the halo swells whenever data lands
    const beat = Math.pow(Math.max(0, Math.sin(t * 2.2)), 8);
    if (core.current) core.current.scale.setScalar(enter * (1 + beat * 0.12));
    if (halo.current) {
      halo.current.scale.setScalar(enter * (1.9 + beat * 0.5 + Math.sin(t * 0.9) * 0.08));
      (halo.current.material as MeshBasicMaterial).opacity = 0.16 + beat * 0.14;
    }
    if (shell.current) {
      shell.current.rotation.set(t * 0.12, t * 0.18, 0);
      shell.current.scale.setScalar(enter * 3.1);
    }

    // orbits draw themselves in, one after another
    orbits.forEach((o, i) => {
      const k = easeOut((t - 0.25 - i * 0.18) / 1.6);
      rings[i].geometry.setDrawRange(0, Math.floor(k * (SEGMENTS + 1)));
    });

    // suppliers ride their orbits
    const na = nodeGeo.getAttribute("position") as BufferAttribute;
    nodeList.forEach((n, i) => {
      const o = orbits[n.orbit];
      const k = easeOut((t - 0.6 - n.orbit * 0.18) / 1.4);
      onOrbit(o, o.phase + n.offset + t * o.speed, v).multiplyScalar(0.6 + k * 0.4);
      if (k <= 0) v.set(0, 0, 0);
      na.setXYZ(i, v.x, v.y, v.z);
    });
    na.needsUpdate = true;

    // category tags (plain DOM, no React roots) follow the first supplier of each orbit
    if (s) s.updateWorldMatrix(true, false);
    orbits.forEach((o, i) => {
      const el = labels.current?.[i];
      if (!el || !s) return;
      onOrbit(o, o.phase + t * o.speed, v).applyMatrix4(s.matrixWorld).project(camera);
      const x = ((v.x + 1) / 2) * size.width;
      const y = ((1 - v.y) / 2) * size.height;
      // hidden until the orbit is drawn, behind the camera, or under the header
      const show = t > 1.4 + i * 0.18 && v.z < 1 && y > 110 && y < size.height - 20;
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -160%)`;
      el.style.opacity = show ? "1" : "0";
    });

    // packets: 0→0.55 supplier to core (category colour), 0.55→1 core back out (white)
    const pa = packetGeo.getAttribute("position") as BufferAttribute;
    const pc = packetGeo.getAttribute("color") as BufferAttribute;
    for (let i = 0; i < PACKETS; i++) {
      const n = nodeList[Math.floor(hash(i + 3) * nodeList.length)];
      const o = orbits[n.orbit];
      const u = (t * (0.18 + hash(i + 5) * 0.14) + hash(i + 7)) % 1;
      onOrbit(o, o.phase + n.offset + t * o.speed, w);
      const inbound = u < 0.55;
      const f = inbound ? u / 0.55 : 1 - (u - 0.55) / 0.45;
      const e = f * f * (3 - 2 * f);
      // curve through a point lifted above the straight line
      v.copy(w).multiplyScalar(1 - e);
      v.y += Math.sin(e * Math.PI) * 0.35 * (hash(i) > 0.5 ? 1 : -1);
      pa.setXYZ(i, v.x, v.y, v.z);
      c.copy(inbound ? o.color : WHITE).multiplyScalar(t < 2 ? 0 : Math.sin(f * Math.PI) * 1.3);
      pc.setXYZ(i, c.r, c.g, c.b);
    }
    pa.needsUpdate = true;
    pc.needsUpdate = true;

    if (dust.current) dust.current.rotation.y = t * 0.012;

    // the AirviaTech jet circles the whole ecosystem
    const j = jet.current;
    if (j) {
      const a = t * 0.16 + 1.2;
      const R = orbits.length ? orbits[orbits.length - 1].radius + 0.35 : 4;
      j.position.set(Math.cos(a) * R, 0.55 + Math.sin(t * 0.6) * 0.12, Math.sin(a) * R);
      j.rotation.y = -(a + Math.PI / 2);
      j.visible = t > 1;
    }
    if (jetBank.current) jetBank.current.rotation.x = -0.32 + Math.sin(t * 0.5) * 0.04;
  });

  return (
    <>
      <points ref={dust} geometry={dustGeo}>
        <pointsMaterial map={tex} size={0.06} color="#9fd6e8" transparent opacity={0.5} depthWrite={false} blending={AdditiveBlending} />
      </points>
      <group ref={root} position={[layout.x, layout.y, 0]} scale={layout.s}>
        <group ref={system}>
          <mesh ref={core}>
            <icosahedronGeometry args={[0.36, 4]} />
            <meshBasicMaterial color="#ffffff" />
          </mesh>
          <mesh ref={halo}>
            <icosahedronGeometry args={[0.36, 3]} />
            <meshBasicMaterial color="#ff5a5f" transparent opacity={0.16} blending={AdditiveBlending} depthWrite={false} />
          </mesh>
          <mesh ref={shell}>
            <icosahedronGeometry args={[0.36, 1]} />
            <meshBasicMaterial color="#67bad5" wireframe transparent opacity={0.16} />
          </mesh>

          {rings.map((l, i) => (
            <primitive key={orbits[i].id} object={l} />
          ))}

          <points ref={nodes} geometry={nodeGeo}>
            <pointsMaterial map={tex} size={0.42} vertexColors transparent depthWrite={false} blending={AdditiveBlending} />
          </points>
          <points ref={packets} geometry={packetGeo}>
            <pointsMaterial map={tex} size={0.2} vertexColors transparent depthWrite={false} blending={AdditiveBlending} />
          </points>

          <group ref={jet} visible={false}>
            <group ref={jetBank}>
              <group scale={0.19}>
                <Suspense fallback={<Airliner />}>
                  <AvtJet />
                  <Contrails x={-4} y={-0.27} z={0.74} />
                </Suspense>
              </group>
            </group>
          </group>
        </group>
      </group>
    </>
  );
}

/** Suppliers hero: every supplier on its category's orbit around the AirviaTech core. */
export function SuppliersOrbit({ categories, className }: { categories: OrbitCategory[]; className?: string }) {
  const labels = useRef<(HTMLDivElement | null)[]>([]);
  return (
    <div className={`${className ?? ""} overflow-hidden`}>
      <SceneCanvas className="absolute inset-0" camera={{ position: [0, 0, 14], fov: 32 }}>
        <Lights />
        <Ecosystem categories={categories} labels={labels} />
      </SceneCanvas>
      {categories.map((c, i) => (
        <div
          key={c.id}
          ref={(el) => {
            labels.current[i] = el;
          }}
          aria-hidden="true"
          className="pointer-events-none absolute left-0 top-0 flex select-none items-center gap-1.5 whitespace-nowrap rounded-full border border-white/15 bg-ink-950/70 px-2.5 py-1 opacity-0 backdrop-blur transition-opacity duration-500"
        >
          <span className="size-1.5 rounded-full" style={{ background: c.color }} />
          <span className="font-display text-[12px] font-semibold tracking-wide text-white">{c.label}</span>
        </div>
      ))}
    </div>
  );
}
