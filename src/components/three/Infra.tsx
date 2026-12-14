"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef } from "react";
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  type Group,
  type InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  type Mesh,
  type MeshBasicMaterial,
  Object3D,
  type Points,
  type PointsMaterial,
  Vector3,
} from "three";
import { prefersReducedMotion } from "@/components/motion/useInView";
import { Airliner } from "./Airliner";
import { AvtJet } from "./AvtJet";
import { makeDotTexture, seeded } from "./Career";
import SceneCanvas from "./SceneCanvas";
import { Contrails, Lights } from "./Sky";

const TAU = Math.PI * 2;
const VIEW_H = 2 * 14 * Math.tan((32 / 2) * (Math.PI / 180));
const SKY = new Color("#67bad5");
const SKY_SOFT = new Color("#9fd6e8");
const CORAL = new Color("#ff5a5f");
const RACK = "#232a5c";
const BG = "#141834";

const hash = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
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

/* ── Hero: the jet over a city of server racks ──────────── */

const CITY_COLS = 18;
const CITY_ROWS = 11;
const PITCH = 0.92;
const PACKETS = 140;

type Rack = { x: number; z: number; h: number };

function cityRacks(): Rack[] {
  const racks: Rack[] = [];
  for (let c = 0; c < CITY_COLS; c++)
    for (let r = 0; r < CITY_ROWS; r++) {
      if (c % 5 === 2 || r % 4 === 1) continue; // streets
      const k = hash(c * 31 + r);
      racks.push({ x: (c - (CITY_COLS - 1) / 2) * PITCH, z: (r - (CITY_ROWS - 1) / 2) * PITCH, h: 0.35 + k * k * 1.9 });
    }
  return racks;
}

function CityRig() {
  const { size } = useThree();
  const pointer = usePointer();
  const city = useRef<Group>(null);
  const bodies = useRef<InstancedMesh>(null);
  const leds = useRef<InstancedMesh>(null);
  const packets = useRef<Points>(null);
  const jet = useRef<Group>(null);
  const tex = useMemo(() => makeDotTexture(), []);
  const racks = useMemo(() => cityRacks(), []);
  const LEDS = 3;

  // streets the data runs along: x-lanes on the street rows, z-lanes on the street columns
  const lanes = useMemo(() => {
    const out: { axis: "x" | "z"; at: number }[] = [];
    for (let r = 0; r < CITY_ROWS; r++) if (r % 4 === 1) out.push({ axis: "x", at: (r - (CITY_ROWS - 1) / 2) * PITCH });
    for (let c = 0; c < CITY_COLS; c++) if (c % 5 === 2) out.push({ axis: "z", at: (c - (CITY_COLS - 1) / 2) * PITCH });
    return out;
  }, []);
  const packetGeo = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(PACKETS * 3), 3));
    const col = new Float32Array(PACKETS * 3);
    for (let i = 0; i < PACKETS; i++) col.set(hash(i + 7) < 0.18 ? [CORAL.r, CORAL.g, CORAL.b] : [SKY_SOFT.r, SKY_SOFT.g, SKY_SOFT.b], i * 3);
    g.setAttribute("color", new BufferAttribute(col, 3));
    return g;
  }, []);
  const grid = useMemo(() => {
    const pos: number[] = [];
    const hx = (CITY_COLS / 2) * PITCH;
    const hz = (CITY_ROWS / 2) * PITCH;
    for (let c = 0; c <= CITY_COLS; c++) pos.push(-hx + c * PITCH, 0, -hz, -hx + c * PITCH, 0, hz);
    for (let r = 0; r <= CITY_ROWS; r++) pos.push(-hx, 0, -hz + r * PITCH, hx, 0, -hz + r * PITCH);
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
    return new LineSegments(g, new LineBasicMaterial({ color: "#3a4a8c", transparent: true, opacity: 0.35 }));
  }, []);

  useEffect(() => {
    const b = bodies.current;
    const l = leds.current;
    if (!b || !l) return;
    const d = new Object3D();
    racks.forEach((r, i) => {
      d.position.set(r.x, r.h / 2, r.z);
      d.scale.set(0.66, r.h, 0.66);
      d.updateMatrix();
      b.setMatrixAt(i, d.matrix);
      for (let k = 0; k < LEDS; k++) {
        d.position.set(r.x - 0.18 + k * 0.18, Math.min(r.h - 0.1, 0.15 + hash(i * 3 + k) * r.h * 0.8), r.z + 0.335);
        d.scale.set(0.09, 0.05, 0.01);
        d.updateMatrix();
        l.setMatrixAt(i * LEDS + k, d.matrix);
      }
    });
    b.instanceMatrix.needsUpdate = true;
    l.instanceMatrix.needsUpdate = true;
  }, [racks]);

  const desktop = size.width >= 1024;
  const viewW = (VIEW_H * size.width) / size.height;
  const layout = desktop
    ? { x: viewW * 0.27, y: -1.9, s: Math.min(0.72, viewW / 17) }
    : { x: 0, y: VIEW_H * (0.5 - 300 / size.height), s: Math.min(0.55, viewW / 9) };
  const c = useMemo(() => new Color(), []);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const p = climb();
    const g = city.current;
    if (g) {
      g.rotation.x = 0.6 + pointer.current.y * 0.06;
      g.rotation.y = -0.62 + Math.sin(t * 0.08) * 0.06 + pointer.current.x * 0.1;
      g.position.y = layout.y - p * 1.2;
    }
    // rack lights blink, a few in coral
    const l = leds.current;
    if (l) {
      for (let i = 0; i < racks.length * LEDS; i++) {
        const on = Math.sin(t * (1.5 + hash(i) * 4) + hash(i + 9) * 20) > 0.2;
        c.copy(hash(i + 3) < 0.12 ? CORAL : SKY).multiplyScalar(on ? 1.6 : 0.25);
        l.setColorAt(i, c);
      }
      if (l.instanceColor) l.instanceColor.needsUpdate = true;
    }
    // packets race along the streets
    const pa = packetGeo.getAttribute("position") as BufferAttribute;
    const hx = (CITY_COLS / 2) * PITCH;
    const hz = (CITY_ROWS / 2) * PITCH;
    for (let i = 0; i < PACKETS; i++) {
      const lane = lanes[i % lanes.length];
      const dir = hash(i + 1) < 0.5 ? 1 : -1;
      const u = (((t * (0.08 + hash(i + 2) * 0.12) * dir + hash(i + 4)) % 1) + 1) % 1;
      if (lane.axis === "x") pa.setXYZ(i, -hx + u * 2 * hx, 0.05, lane.at);
      else pa.setXYZ(i, lane.at, 0.05, -hz + u * 2 * hz);
    }
    pa.needsUpdate = true;
    if (packets.current) (packets.current.material as PointsMaterial).opacity = 0.9;

    const j = jet.current;
    if (j) {
      j.position.set(
        (desktop ? viewW * 0.16 : 0.2) + pointer.current.x * 0.4,
        (desktop ? 1.5 : VIEW_H * (0.5 - 170 / size.height)) + Math.sin(t * 0.8) * 0.1 + p * 2.4 - pointer.current.y * 0.25,
        2,
      );
      j.rotation.set(0.28 + Math.sin(t * 0.55) * 0.05 + pointer.current.x * 0.1, -0.5 + pointer.current.x * 0.08, 0.06 + p * 0.2);
    }
  });

  return (
    <>
      <fog attach="fog" args={[BG, 12, 24]} />
      <group ref={city} position={[layout.x, layout.y, 0]} scale={layout.s} rotation={[0.6, -0.62, 0]}>
        <primitive object={grid} />
        <instancedMesh ref={bodies} args={[undefined, undefined, racks.length]}>
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial color={RACK} roughness={0.55} metalness={0.35} />
        </instancedMesh>
        <instancedMesh ref={leds} args={[undefined, undefined, racks.length * LEDS]}>
          <boxGeometry args={[1, 1, 1]} />
          <meshBasicMaterial toneMapped={false} />
        </instancedMesh>
        <points ref={packets} geometry={packetGeo}>
          <pointsMaterial map={tex} size={0.22} vertexColors transparent depthWrite={false} blending={AdditiveBlending} />
        </points>
      </group>
      <group ref={jet} scale={desktop ? 0.5 : 0.32}>
        <Suspense
          fallback={
            <>
              <Airliner />
              <Contrails />
            </>
          }
        >
          <AvtJet />
          <Contrails x={-4} y={-0.27} z={0.74} />
        </Suspense>
      </group>
    </>
  );
}

export function InfraCity({ className }: { className?: string }) {
  return (
    <SceneCanvas className={className} camera={{ position: [0, 0, 14], fov: 32 }}>
      <Lights />
      <CityRig />
    </SceneCanvas>
  );
}

/* ── Traffic: queries streaming through the gates ───────── */

const FLOW = 3200;

function StreamRig() {
  const { size } = useThree();
  const tex = useMemo(() => makeDotTexture(), []);
  const rings = useRef<(Mesh | null)[]>([]);
  const reduced = useMemo(() => prefersReducedMotion(), []);
  const flow = useMemo(() => {
    const rnd = seeded(23);
    const a = new Float32Array(FLOW);
    const r = new Float32Array(FLOW);
    const off = new Float32Array(FLOW);
    const v = new Float32Array(FLOW);
    const col = new Float32Array(FLOW * 3);
    for (let i = 0; i < FLOW; i++) {
      a[i] = rnd() * TAU;
      r[i] = Math.sqrt(rnd()) * 0.85;
      off[i] = rnd();
      v[i] = 0.06 + rnd() * 0.08;
      const cc = rnd() < 0.1 ? CORAL : rnd() < 0.5 ? SKY : SKY_SOFT;
      col.set([cc.r, cc.g, cc.b], i * 3);
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(FLOW * 3), 3));
    g.setAttribute("color", new BufferAttribute(col, 3));
    return { a, r, off, v, g };
  }, []);

  const viewW = (VIEW_H * size.width) / size.height;
  // the tube fills most of the band's height
  const s = VIEW_H / 3;
  const half = viewW / (2 * s) + 1;
  // three gates, one over each card (pulled in a little for the turn below)
  const GATES = [-0.3, 0, 0.3].map((k) => (k * viewW) / s);

  useFrame((state) => {
    const t = reduced ? 3 : state.clock.elapsedTime;
    const pos = flow.g.getAttribute("position") as BufferAttribute;
    for (let i = 0; i < FLOW; i++) {
      const u = (flow.off[i] + t * flow.v[i]) % 1;
      const x = -half + u * 2 * half;
      // the stream tightens as it passes through each gate
      let squeeze = 1;
      for (const gx of GATES) squeeze = Math.min(squeeze, 0.45 + 0.55 * Math.min(1, Math.abs(x - gx) / 1.4));
      const a = flow.a[i] + t * 0.6 + x * 0.15;
      const r = flow.r[i] * squeeze;
      pos.setXYZ(i, x, Math.sin(a) * r, Math.cos(a) * r * 0.6);
    }
    pos.needsUpdate = true;
    rings.current.forEach((m, k) => {
      if (!m) return;
      const pulse = (t * 0.9 + k * 0.33) % 1;
      (m.material as MeshBasicMaterial).opacity = 0.35 + 0.45 * (1 - pulse);
      m.scale.setScalar(1 + pulse * 0.12);
    });
  });

  return (
    // turned a little so the gates read as rings
    <group scale={s} rotation-y={-0.38}>
      <points geometry={flow.g}>
        <pointsMaterial map={tex} size={0.11 * s} vertexColors transparent depthWrite={false} blending={AdditiveBlending} />
      </points>
      {GATES.map((gx, k) => (
        <mesh key={k} ref={(el) => void (rings.current[k] = el)} position={[gx, 0, 0]} rotation-y={Math.PI / 2}>
          <torusGeometry args={[1.05, 0.025, 12, 96]} />
          <meshBasicMaterial color={k === 1 ? CORAL : SKY} transparent toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

export function InfraStream({ className }: { className?: string }) {
  return (
    <SceneCanvas className={className} camera={{ position: [0, 0, 14], fov: 32 }}>
      <StreamRig />
    </SceneCanvas>
  );
}

/* ── Technology: a data centre that answers each advantage ─
   0 real-time, 1 scalable, 2 security, 3 API, 4 cloud (same
   order as infrastructure.technology.items).                 */

const COLS = 4;
const ROWS = 3;
const RACKS = COLS * ROWS;
const RACK_H = 2;
const FLY = 420;
const NODES = 6;

const core = (i: number) => {
  const c = i % COLS;
  return c === 1 || c === 2;
};
const rackPos = (i: number, out: Vector3) => out.set(((i % COLS) - (COLS - 1) / 2) * 1.3, 0, (Math.floor(i / COLS) - (ROWS - 1) / 2) * 1.35);

/** Where packet i is in state s at time t (data-centre coordinates). */
function packetAt(s: number, i: number, t: number, out: Vector3) {
  const h = hash(i);
  const u = (h + t * (0.18 + hash(i + 5) * 0.2)) % 1;
  switch (s) {
    // real-time: streams run through the racks
    case 0: {
      const row = Math.floor(hash(i + 8) * ROWS);
      return out.set(-4.4 + u * 8.8, 0.3 + hash(i + 9) * 1.5, (row - (ROWS - 1) / 2) * 1.35 + 0.62);
    }
    // scalable: load spread down onto every rack
    case 1: {
      rackPos(i % RACKS, out);
      return out.set(out.x + (hash(i + 3) - 0.5) * 0.5, RACK_H + 2.6 - u * 2.6, out.z + (hash(i + 4) - 0.5) * 0.5);
    }
    // security: traffic held at the shield, circling outside it
    case 2: {
      const a = h * TAU + t * (0.25 + hash(i + 2) * 0.2);
      const b = Math.acos(1 - hash(i + 6) * 1.1);
      const r = 3.45 + Math.sin(t * 2 + i) * 0.06;
      return out.set(r * Math.sin(b) * Math.cos(a), 0.2 + r * Math.cos(b), r * Math.sin(b) * Math.sin(a));
    }
    // API: packets ride the cables to the outside systems and back
    case 3: {
      const n = i % NODES;
      const a = (n / NODES) * TAU;
      const f = i % 2 ? u : 1 - u;
      return out.set(Math.cos(a) * 4.2 * f, 1 + Math.sin(f * Math.PI) * 0.6, Math.sin(a) * 4.2 * f);
    }
    // cloud: data rising into the cloud, mirrored to the backup below
    default: {
      rackPos(i % RACKS, out);
      const up = i % 3 !== 0;
      return out.set(out.x * (1 - u * 0.4), up ? 1.2 + RACK_H + u * 1.8 : 1.2 - u * 2.2, out.z * (1 - u * 0.4));
    }
  }
}

function CentreRig({ active }: { active: number }) {
  const { size, invalidate } = useThree();
  const pointer = usePointer();
  const reduced = useMemo(() => prefersReducedMotion(), []);
  const rig = useRef<Group>(null);
  const bodies = useRef<InstancedMesh>(null);
  const ghosts = useRef<InstancedMesh>(null);
  const leds = useRef<InstancedMesh>(null);
  const dome = useRef<Mesh>(null);
  const nodes = useRef<Group>(null);
  const cloud = useRef<Points>(null);
  const tex = useMemo(() => makeDotTexture(), []);
  const LEDS = 8;

  const st = useMemo(
    () => ({
      scale: new Float32Array(RACKS),
      lift: 0,
      fly: Array.from({ length: FLY }, () => new Vector3()),
      started: false,
    }),
    [],
  );
  const flyGeo = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(FLY * 3), 3));
    const col = new Float32Array(FLY * 3);
    for (let i = 0; i < FLY; i++) col.set(hash(i + 11) < 0.15 ? [CORAL.r, CORAL.g, CORAL.b] : [SKY_SOFT.r, SKY_SOFT.g, SKY_SOFT.b], i * 3);
    g.setAttribute("color", new BufferAttribute(col, 3));
    return g;
  }, []);
  const cloudGeo = useMemo(() => {
    const rnd = seeded(77);
    const pos = new Float32Array(900 * 3);
    for (let i = 0; i < 900; i++) {
      // a few overlapping puffs
      const puff = [
        [-1.2, 0, 0, 1.4],
        [0.4, 0.3, 0.2, 1.7],
        [1.6, -0.1, -0.2, 1.2],
      ][i % 3];
      const a = rnd() * TAU;
      const b = Math.acos(2 * rnd() - 1);
      const r = puff[3] * Math.cbrt(rnd());
      pos.set([puff[0] + r * Math.sin(b) * Math.cos(a), RACK_H + 3.4 + puff[1] + r * Math.cos(b) * 0.55, puff[2] + r * Math.sin(b) * Math.sin(a) * 0.8], i * 3);
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(pos, 3));
    return g;
  }, []);
  const cables = useMemo(() => {
    const pos: number[] = [];
    for (let n = 0; n < NODES; n++) {
      const a = (n / NODES) * TAU;
      for (let k = 0; k < 24; k++) {
        const f0 = k / 24;
        const f1 = (k + 1) / 24;
        pos.push(Math.cos(a) * 4.2 * f0, 1 + Math.sin(f0 * Math.PI) * 0.6, Math.sin(a) * 4.2 * f0);
        pos.push(Math.cos(a) * 4.2 * f1, 1 + Math.sin(f1 * Math.PI) * 0.6, Math.sin(a) * 4.2 * f1);
      }
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
    return new LineSegments(g, new LineBasicMaterial({ color: SKY, transparent: true, opacity: 0 }));
  }, []);
  const tmp = useMemo(() => ({ d: new Object3D(), v: new Vector3(), c: new Color() }), []);

  useEffect(() => invalidate(), [active, invalidate]);

  const viewW = (VIEW_H * size.width) / size.height;
  // close on the racks for real-time and scale, wider for the shield, cables and cloud
  const near = Math.min(1.45, viewW / 7, VIEW_H / 6);
  const far = Math.min(1.05, viewW / 9.8, VIEW_H / 8.6);

  useFrame((state, dt) => {
    const t = state.clock.elapsedTime;
    const k = reduced ? 1 : Math.min(1, dt * 4);
    const g = rig.current;
    if (g) {
      const z = active <= 1 ? near : far;
      g.scale.setScalar(g.scale.x + (z - g.scale.x) * k * 0.6);
      g.position.y = -0.9 * g.scale.x + (active === 4 ? -0.8 * g.scale.x : 0);
      g.rotation.x = 0.5 + pointer.current.y * 0.1;
      g.rotation.y = -0.7 + (reduced ? 0 : Math.sin(t * 0.18) * 0.25) + pointer.current.x * 0.25;
    }

    // racks: the core always, the rest join for scale; the cluster lifts into the cloud
    st.lift += ((active === 4 ? 1.2 : 0) - st.lift) * k;
    const b = bodies.current;
    const gh = ghosts.current;
    const l = leds.current;
    if (b && gh && l) {
      for (let i = 0; i < RACKS; i++) {
        const want = core(i) || active === 1 ? 1 : 0;
        // the extra racks arrive one after another
        const kk = reduced ? 1 : Math.min(1, dt * (3 + (i % COLS) * 0.8));
        st.scale[i] += (want - st.scale[i]) * kk;
        const s = Math.max(0.0001, st.scale[i]);
        rackPos(i, tmp.v);
        tmp.d.position.set(tmp.v.x, st.lift + (RACK_H * s) / 2, tmp.v.z);
        tmp.d.scale.set(0.95 * s, RACK_H * s, 1.05 * s);
        tmp.d.updateMatrix();
        b.setMatrixAt(i, tmp.d.matrix);
        // the backup copy waits below in cloud mode
        const ghostS = Math.max(0.0001, s * (st.lift / 1.2));
        tmp.d.position.set(tmp.v.x, -1.6 - (RACK_H * ghostS) / 2 + 0.6, tmp.v.z);
        tmp.d.scale.set(0.95 * ghostS, RACK_H * ghostS * 0.6, 1.05 * ghostS);
        tmp.d.updateMatrix();
        gh.setMatrixAt(i, tmp.d.matrix);
        for (let j = 0; j < LEDS; j++) {
          const idx = i * LEDS + j;
          tmp.d.position.set(tmp.v.x - 0.3 + (j % 2) * 0.18, st.lift + (0.25 + Math.floor(j / 2) * 0.42) * s, tmp.v.z + 0.53 * s);
          tmp.d.scale.set(0.1 * s, 0.06 * s, 0.01);
          tmp.d.updateMatrix();
          l.setMatrixAt(idx, tmp.d.matrix);
          // real-time blinks fast; security turns the lights coral
          const rate = active === 0 ? 9 : 2.5;
          const on = Math.sin(t * (rate + hash(idx) * rate) + hash(idx + 5) * 20) > 0;
          tmp.c.copy(active === 2 ? CORAL : hash(idx + 2) < 0.1 ? CORAL : SKY).multiplyScalar(on ? 1.7 : 0.25);
          l.setColorAt(idx, tmp.c);
        }
      }
      b.instanceMatrix.needsUpdate = true;
      gh.instanceMatrix.needsUpdate = true;
      l.instanceMatrix.needsUpdate = true;
      if (l.instanceColor) l.instanceColor.needsUpdate = true;
    }

    // packets glide to the paths of the current mode
    const fa = flyGeo.getAttribute("position") as BufferAttribute;
    for (let i = 0; i < FLY; i++) {
      packetAt(active, i, t, tmp.v);
      if (!st.started || reduced) st.fly[i].copy(tmp.v);
      else st.fly[i].lerp(tmp.v, Math.min(1, dt * (5 + hash(i) * 4)));
      fa.setXYZ(i, st.fly[i].x, st.fly[i].y, st.fly[i].z);
    }
    st.started = true;
    fa.needsUpdate = true;

    // the extras for each mode fade in and out
    const fade = (m: { opacity: number }, on: boolean, max: number) => (m.opacity += ((on ? max : 0) - m.opacity) * k);
    const d = dome.current;
    if (d) {
      fade(d.material as MeshBasicMaterial, active === 2, 0.32);
      d.scale.setScalar(d.scale.x + ((active === 2 ? 1 : 0.6) - d.scale.x) * k);
      d.rotation.y = t * 0.15;
    }
    fade(cables.material as LineBasicMaterial, active === 3, 0.55);
    const n = nodes.current;
    if (n) {
      n.children.forEach((c) => {
        const m = (c as Mesh).material as MeshBasicMaterial;
        fade(m, active === 3, 1);
      });
    }
    if (cloud.current) fade(cloud.current.material as PointsMaterial, active === 4, 0.55);
    if (gh) fade(gh.material as MeshBasicMaterial, active === 4, 0.25);
  });

  return (
    <group ref={rig} scale={near} position={[0, -0.9 * near, 0]} rotation={[0.5, -0.7, 0]}>
      <gridHelper args={[11, 22, "#3a4a8c", "#283466"]} position-y={-0.01} />
      <instancedMesh ref={bodies} args={[undefined, undefined, RACKS]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color={RACK} roughness={0.5} metalness={0.4} />
      </instancedMesh>
      <instancedMesh ref={ghosts} args={[undefined, undefined, RACKS]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial color={SKY} wireframe transparent opacity={0} depthWrite={false} />
      </instancedMesh>
      <instancedMesh ref={leds} args={[undefined, undefined, RACKS * LEDS]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      <points geometry={flyGeo}>
        <pointsMaterial map={tex} size={0.2} vertexColors transparent opacity={0.95} depthWrite={false} blending={AdditiveBlending} />
      </points>
      <mesh ref={dome} position-y={0.2} scale={0.6}>
        <icosahedronGeometry args={[3.2, 2]} />
        <meshBasicMaterial color={SKY} wireframe transparent opacity={0} depthWrite={false} />
      </mesh>
      <primitive object={cables} />
      <group ref={nodes}>
        {Array.from({ length: NODES }, (_, n) => {
          const a = (n / NODES) * TAU;
          return (
            <mesh key={n} position={[Math.cos(a) * 4.2, 1, Math.sin(a) * 4.2]}>
              <octahedronGeometry args={[0.28, 0]} />
              <meshBasicMaterial color={n % 2 ? SKY : CORAL} transparent opacity={0} toneMapped={false} />
            </mesh>
          );
        })}
      </group>
      <points ref={cloud} geometry={cloudGeo}>
        <pointsMaterial map={tex} size={0.22} color="#cfe0ff" transparent opacity={0} depthWrite={false} blending={AdditiveBlending} />
      </points>
    </group>
  );
}

export function InfraCentre({ className, active }: { className?: string; active: number }) {
  return (
    <SceneCanvas className={className} camera={{ position: [0, 0, 14], fov: 32 }}>
      <Lights />
      <CentreRig active={active} />
    </SceneCanvas>
  );
}
