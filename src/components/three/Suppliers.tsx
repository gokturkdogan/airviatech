"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  CircleGeometry,
  DoubleSide,
  type Group,
  type InstancedMesh,
  type LineSegments,
  type Mesh,
  type MeshBasicMaterial,
  Object3D,
  RingGeometry,
  type Points,
  Vector3,
} from "three";
import { prefersReducedMotion } from "@/components/motion/useInView";
import { makeDotTexture } from "./Career";
import { fibonacciSphere } from "./geo";
import SceneCanvas from "./SceneCanvas";
import { Lights } from "./Sky";

export type OrbitCategory = { id: string; label: string; items: string[]; color: string };

const TAU = Math.PI * 2;
const VIEW_H = 2 * 14 * Math.tan((32 / 2) * (Math.PI / 180));
const R = 1.8; // radius of the assembled sphere
const LINKS = 3; // bonds per tile to its nearest neighbours
const DOCK_START = 0.25; // s
const DOCK_SPREAD = 2.2; // s over which the tiles arrive
const DOCK_TIME = 1.3; // s per tile flight
const CYCLE = 1.7; // s per undock / redock
const DUST = 300;
const BODY = new Color("#161c44");

const hash = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const easeOutBack = (x: number) => {
  const y = clamp01(x) - 1;
  return 1 + 2.2 * y * y * y + 1.2 * y * y;
};
/** 0 at the top of the page, 1 once the first screen has scrolled away. */
const climb = () => Math.min(1, window.scrollY / Math.max(1, window.innerHeight));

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

type Tile = { name: string; cat: number; normal: Vector3; from: Vector3; spin: number; at: number; links: number[] };

function Assembly({ categories, tag }: { categories: OrbitCategory[]; tag: RefObject<HTMLDivElement | null> }) {
  const { size, camera } = useThree();
  const pointer = usePointer();
  const reduced = useMemo(() => prefersReducedMotion(), []);
  const tex = useMemo(() => makeDotTexture(), []);

  const root = useRef<Group>(null);
  const sphere = useRef<Group>(null);
  const tiles = useRef<InstancedMesh>(null);
  const frames = useRef<InstancedMesh>(null);
  const bonds = useRef<LineSegments>(null);
  const core = useRef<Mesh>(null);
  const halo = useRef<Mesh>(null);
  const shell = useRef<Mesh>(null);
  const ring = useRef<Group>(null);
  const spark = useRef<Mesh>(null);
  const dust = useRef<Points>(null);

  const colours = useMemo(() => categories.map((c) => new Color(c.color)), [categories]);

  // one hexagonal tile per supplier, its place on the sphere spread so the categories mix
  const list = useMemo<Tile[]>(() => {
    const names = categories.flatMap((c, ci) => c.items.map((name) => ({ name, cat: ci })));
    const n = names.length;
    const slots = fibonacciSphere(n, 1);
    const out = names.map((s, i) => {
      const normal = slots[(i * 29) % n].clone();
      const a = hash(i) * TAU;
      const b = (hash(i + 5) - 0.5) * Math.PI;
      return {
        ...s,
        normal,
        from: new Vector3(Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)).multiplyScalar(9 + hash(i + 9) * 4),
        spin: (hash(i + 3) - 0.5) * 8,
        at: DOCK_START + hash(i + 11) * DOCK_SPREAD,
        links: [] as number[],
      };
    });
    // bonds to the nearest neighbours on the sphere
    out.forEach((tile, i) => {
      tile.links = out
        .map((o, j) => ({ j, d: i === j ? 9 : tile.normal.distanceToSquared(o.normal) }))
        .sort((p, q) => p.d - q.d)
        .slice(0, LINKS)
        .map((x) => x.j)
        .filter((j) => j > i || !out[j].links.includes(i));
    });
    return out;
  }, [categories]);

  const bondCount = useMemo(() => list.reduce((a, t) => a + t.links.length, 0), [list]);
  // a hexagonal cell: a dark glass fill and a neon frame in the category colour
  const hex = useMemo(() => ({ fill: new CircleGeometry(0.25, 6), frame: new RingGeometry(0.25, 0.3, 6, 1) }), []);
  useEffect(
    () => () => {
      hex.fill.dispose();
      hex.frame.dispose();
    },
    [hex],
  );

  const geos = useMemo(() => {
    const bond = new BufferGeometry();
    bond.setAttribute("position", new BufferAttribute(new Float32Array(bondCount * 6), 3));
    bond.setAttribute("color", new BufferAttribute(new Float32Array(bondCount * 6), 3));
    const d = new Float32Array(DUST * 3);
    for (let k = 0; k < DUST; k++) {
      const r = 4 + hash(k) * 9;
      const a = hash(k + 1) * TAU;
      const b = (hash(k + 2) - 0.5) * Math.PI;
      d.set([Math.cos(a) * Math.cos(b) * r, Math.sin(b) * r * 0.6, Math.sin(a) * Math.cos(b) * r - 4], k * 3);
    }
    const dustG = new BufferGeometry();
    dustG.setAttribute("position", new BufferAttribute(d, 3));
    return { bond, dustG };
  }, [bondCount]);

  const desktop = size.width >= 1024;
  const viewW = (VIEW_H * size.width) / size.height;
  const layout = desktop
    ? { x: viewW * 0.26, y: -0.1, s: Math.min(1, viewW / 13) }
    : { x: 0, y: VIEW_H * (0.5 - 290 / size.height), s: Math.min(0.68, viewW / 6.4) };

  const scratch = useMemo(
    () => ({
      dummy: new Object3D(),
      v: new Vector3(),
      w: new Vector3(),
      axis: new Vector3(),
      col: new Color(),
      pos: new Float32Array(list.length * 3),
      lastTag: -1,
      cycle: -1,
      live: -1,
    }),
    [list.length],
  );

  useFrame((state) => {
    const { dummy, v, w, axis, col, pos } = scratch;
    const t = reduced ? 9 : state.clock.elapsedTime;
    const up = climb();
    const assembled = clamp01((t - DOCK_START - DOCK_SPREAD) / DOCK_TIME);

    const r = root.current;
    if (r) {
      r.position.set(layout.x + pointer.current.x * 0.3, layout.y + up * 2.2 - pointer.current.y * 0.2, 0);
      r.scale.setScalar(layout.s * (1 - up * 0.15));
    }
    const sp = sphere.current;
    if (sp) {
      sp.rotation.y = t * 0.16 + pointer.current.x * 0.4;
      sp.rotation.x = 0.25 + Math.sin(t * 0.2) * 0.1 + pointer.current.y * 0.25;
    }

    // which supplier is undocking right now
    const cycleNo = Math.floor(Math.max(0, t - 4) / CYCLE);
    const cycleU = (Math.max(0, t - 4) % CYCLE) / CYCLE;
    // at the start of each cycle pick a supplier on the side facing us, so its name can show
    if (cycleNo !== scratch.cycle && sp) {
      scratch.cycle = cycleNo;
      scratch.live = -1;
      if (t > 4 && !reduced) {
        const start = Math.floor(hash(cycleNo * 7 + 1) * list.length);
        for (let k = 0; k < list.length; k++) {
          const i = (start + k * 7) % list.length;
          if (v.copy(list[i].normal).applyQuaternion(sp.quaternion).z > 0.45) {
            scratch.live = i;
            break;
          }
        }
      }
    }
    const live = scratch.live;

    // "connect" wave: a band of light sweeping across the sphere
    const wave = -1.4 + ((t * 0.28) % 1) * 3.2;
    axis.set(Math.sin(t * 0.13), 0.55, Math.cos(t * 0.13)).normalize();

    const mesh = tiles.current;
    const edge = frames.current;
    if (mesh && edge) {
      for (let i = 0; i < list.length; i++) {
        const tile = list[i];
        const u = clamp01((t - tile.at) / DOCK_TIME);
        const e = easeOutBack(u);
        // home on the sphere, plus a lift while this tile undocks and redocks
        const lift = i === live ? Math.sin(cycleU * Math.PI) * 0.75 : 0;
        v.copy(tile.normal).multiplyScalar(R + lift);
        // fly in from far away along a curve, spinning
        w.copy(tile.from).lerp(v, e);
        w.addScaledVector(tile.normal, Math.sin(u * Math.PI) * 1.2);
        pos[i * 3] = w.x;
        pos[i * 3 + 1] = w.y;
        pos[i * 3 + 2] = w.z;
        dummy.position.copy(w);
        dummy.lookAt(v.copy(w).add(tile.normal));
        dummy.rotateZ((1 - e) * tile.spin + (i === live ? cycleU * Math.PI * 2 : 0));
        dummy.scale.setScalar(u > 0 ? 0.35 + Math.min(1, u * 1.6) * 0.65 : 0.0001);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        edge.setMatrixAt(i, dummy.matrix);
        const band = Math.exp(-Math.pow(tile.normal.dot(axis) - wave, 2) / 0.025) * assembled;
        const flash = i === live ? Math.sin(cycleU * Math.PI) : 0;
        edge.setColorAt(i, col.copy(colours[tile.cat]).multiplyScalar(1.1 + band * 1.6 + flash * 1.5));
        mesh.setColorAt(i, col.copy(BODY).lerp(colours[tile.cat], 0.16 + band * 0.45 + flash * 0.7));
      }
      mesh.instanceMatrix.needsUpdate = true;
      edge.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      if (edge.instanceColor) edge.instanceColor.needsUpdate = true;
    }

    // bonds between neighbours, once both have docked
    const ba = geos.bond.getAttribute("position") as BufferAttribute;
    const bc = geos.bond.getAttribute("color") as BufferAttribute;
    let s = 0;
    for (let i = 0; i < list.length; i++) {
      const tile = list[i];
      for (const j of tile.links) {
        const on = clamp01((t - Math.max(tile.at, list[j].at) - DOCK_TIME * 0.8) / 0.6);
        ba.setXYZ(s * 2, pos[i * 3] * 0.985, pos[i * 3 + 1] * 0.985, pos[i * 3 + 2] * 0.985);
        ba.setXYZ(s * 2 + 1, pos[j * 3] * 0.985, pos[j * 3 + 1] * 0.985, pos[j * 3 + 2] * 0.985);
        const ci = colours[tile.cat];
        const cj = colours[list[j].cat];
        const k = on * 0.55;
        bc.setXYZ(s * 2, ci.r * k, ci.g * k, ci.b * k);
        bc.setXYZ(s * 2 + 1, cj.r * k, cj.g * k, cj.b * k);
        s++;
      }
    }
    ba.needsUpdate = true;
    bc.needsUpdate = true;

    // the AirviaTech core brightens as the sphere completes
    const beat = Math.pow(Math.max(0, Math.sin(t * 2.2)), 10);
    if (core.current) core.current.scale.setScalar(0.4 + assembled * 0.6 + beat * 0.08);
    if (halo.current) {
      halo.current.scale.setScalar((1.8 + beat * 0.4) * (0.5 + assembled * 0.5));
      (halo.current.material as MeshBasicMaterial).opacity = 0.12 + assembled * 0.14 + beat * 0.1;
    }
    if (shell.current) shell.current.rotation.set(t * 0.1, -t * 0.14, 0);
    if (ring.current) {
      ring.current.rotation.set(1.2 + pointer.current.y * 0.1, 0, -0.35 + Math.sin(t * 0.15) * 0.05);
      ring.current.scale.setScalar(Math.max(0.001, easeOutBack((t - 2.2) / 1.4)));
    }
    if (spark.current) {
      const a = t * 0.9;
      spark.current.position.set(Math.cos(a) * R * 1.55, Math.sin(a) * R * 1.55, 0);
    }
    if (dust.current) dust.current.rotation.y = t * 0.01;

    // name tag of the supplier redocking
    const el = tag.current;
    if (el && r) {
      if (live !== scratch.lastTag) {
        scratch.lastTag = live;
        if (live >= 0) {
          const tile = list[live];
          const c = categories[tile.cat];
          (el.children[0] as HTMLElement).style.background = c.color;
          (el.children[1] as HTMLElement).textContent = tile.name;
          (el.children[2] as HTMLElement).textContent = c.label;
        }
      }
      if (live < 0 || !sp) el.style.opacity = "0";
      else {
        sp.updateWorldMatrix(true, false);
        v.set(pos[live * 3], pos[live * 3 + 1], pos[live * 3 + 2]).applyMatrix4(sp.matrixWorld);
        const facing = v.z > -0.6; // only while on our side
        v.project(camera);
        const x = ((v.x + 1) / 2) * size.width;
        const y = ((1 - v.y) / 2) * size.height;
        el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -170%)`;
        // hidden behind the sphere or up under the header and breadcrumb
        el.style.opacity = facing && y > 170 ? Math.min(1, Math.sin(cycleU * Math.PI) * 2.2).toFixed(3) : "0";
      }
    }
  });

  return (
    <>
      <points ref={dust} geometry={geos.dustG}>
        <pointsMaterial map={tex} size={0.06} color="#9fd6e8" transparent opacity={0.45} depthWrite={false} blending={AdditiveBlending} />
      </points>
      <group ref={root} position={[layout.x, layout.y, 0]} scale={layout.s}>
        {/* the core lights the tiles from inside */}
        <pointLight intensity={6} distance={6} color="#ff8a80" />
        <group ref={sphere}>
          <mesh ref={core}>
            <icosahedronGeometry args={[0.42, 4]} />
            <meshBasicMaterial color="#ffffff" toneMapped={false} />
          </mesh>
          <mesh ref={halo}>
            <icosahedronGeometry args={[0.42, 3]} />
            <meshBasicMaterial color="#ff5a5f" transparent opacity={0.15} blending={AdditiveBlending} depthWrite={false} />
          </mesh>
          <mesh ref={shell} scale={2.3}>
            <icosahedronGeometry args={[0.42, 1]} />
            <meshBasicMaterial color="#67bad5" wireframe transparent opacity={0.18} />
          </mesh>
          <lineSegments ref={bonds} geometry={geos.bond}>
            <lineBasicMaterial vertexColors transparent blending={AdditiveBlending} depthWrite={false} />
          </lineSegments>
          <instancedMesh ref={tiles} args={[hex.fill, undefined, list.length]}>
            <meshBasicMaterial transparent opacity={0.82} side={DoubleSide} depthWrite={false} toneMapped={false} />
          </instancedMesh>
          <instancedMesh ref={frames} args={[hex.frame, undefined, list.length]}>
            <meshBasicMaterial side={DoubleSide} toneMapped={false} />
          </instancedMesh>
        </group>
        {/* a single orbit with a spark on it, the platform's pulse */}
        <group ref={ring}>
          <mesh>
            <torusGeometry args={[R * 1.55, 0.008, 6, 160]} />
            <meshBasicMaterial color="#ff5a5f" transparent opacity={0.4} toneMapped={false} />
          </mesh>
          <mesh ref={spark}>
            <sphereGeometry args={[0.07, 16, 16]} />
            <meshBasicMaterial color="#ffffff" toneMapped={false} />
          </mesh>
        </group>
      </group>
    </>
  );
}

/**
 * Suppliers hero: every supplier is a hexagonal tile in its category's
 * colour. The tiles fly in from all around and dock into one sphere around
 * the AirviaTech core, bonded to their neighbours; a "connect" wave sweeps
 * across it, and every few seconds one supplier undocks, turns and docks
 * again, its name shown beside it.
 */
export function SuppliersOrbit({ categories, className }: { categories: OrbitCategory[]; className?: string }) {
  const tag = useRef<HTMLDivElement>(null);
  return (
    <div className={`${className ?? ""} overflow-hidden`}>
      <SceneCanvas className="absolute inset-0" camera={{ position: [0, 0, 14], fov: 32 }}>
        <Lights />
        <Assembly categories={categories} tag={tag} />
      </SceneCanvas>
      <div
        ref={tag}
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-0 flex select-none items-center gap-2 whitespace-nowrap rounded-full border border-white/15 bg-ink-950/75 px-3 py-1.5 opacity-0 shadow-[0_10px_30px_-12px_rgb(0_0_0/0.8)] backdrop-blur"
      >
        <span className="size-2 rounded-full" />
        <span className="font-display text-[13px] font-semibold text-white" />
        <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-mist" />
      </div>
    </div>
  );
}
