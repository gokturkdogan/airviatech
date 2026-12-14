"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { type RefObject, Suspense, useEffect, useMemo, useRef } from "react";
import { prefersReducedMotion } from "@/components/motion/useInView";
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  type Group,
  LineSegments,
  type Mesh,
  type MeshBasicMaterial,
  Line,
  LineBasicMaterial,
  type Points,
  type PointsMaterial,
  Quaternion,
  SRGBColorSpace,
  Vector3,
} from "three";
import { Airliner } from "./Airliner";
import { AvtJet } from "./AvtJet";
import SceneCanvas from "./SceneCanvas";
import { Clouds, Contrails, Lights } from "./Sky";
import { fibonacciSphere, latLonToVec3 } from "./geo";

/** 0 at the top of the page, 1 once the first screen has scrolled away. */
const climb = () => Math.min(1, window.scrollY / Math.max(1, window.innerHeight));

export function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** Soft round sprite so points read as glowing dots, not squares. */
export function makeDotTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.35, "rgba(255,255,255,0.6)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

/* ── Hero: the AirviaTech jet climbing through the deck ──── */

const CLOUD_BAND: [number, number] = [-6.5, 2.5];

/** Stars above the cloud deck; they come out as the page climbs. */
function Stars({ count = 420 }) {
  const ref = useRef<Points>(null);
  const tex = useMemo(() => makeDotTexture(), []);
  const geo = useMemo(() => {
    const rnd = seeded(19);
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) pos.set([-22 + rnd() * 44, -2 + rnd() * 14, -18 + rnd() * 6], i * 3);
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(pos, 3));
    return g;
  }, [count]);

  useFrame((state) => {
    const p = ref.current;
    if (!p) return;
    const m = p.material as PointsMaterial;
    m.opacity = 0.12 + climb() * 0.75 + Math.sin(state.clock.elapsedTime * 1.3) * 0.04;
    p.position.y = -climb() * 2.5;
  });

  return (
    <points ref={ref} geometry={geo}>
      <pointsMaterial map={tex} size={0.16} color="#dfe9ff" transparent depthWrite={false} blending={AdditiveBlending} />
    </points>
  );
}

/** Free space beside the headline, as fractions of the hero: centre x/y and width. */
export type HeroSlot = { x: number; y: number; w: number };

function ClimbingJet({ slot }: { slot?: RefObject<HeroSlot | null> }) {
  const group = useRef<Group>(null);
  const { size } = useThree();
  const pointer = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      pointer.current.x = e.clientX / window.innerWidth - 0.5;
      pointer.current.y = e.clientY / window.innerHeight - 0.5;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, []);

  const desktop = size.width >= 1024;
  // world units visible at z = 0 (camera z = 14, fov 32)
  const viewH = 2 * 14 * Math.tan((32 / 2) * (Math.PI / 180));
  const viewW = (viewH * size.width) / size.height;
  // Phones: the jet climbs through the open sky above the headline.
  const base = desktop
    ? { x: 3.2, y: 1.3, s: 0.6 }
    : { x: viewW * 0.06, y: viewH * (0.5 - 230 / size.height), s: Math.min(0.38, Math.max(0.24, viewW * 0.092)) };

  useFrame((state) => {
    const g = group.current;
    if (!g) return;
    const t = state.clock.elapsedTime;
    const p = climb();
    // Desktop: fly level with the headline, centred in the space beside it.
    const sl = desktop ? slot?.current : null;
    const bx = sl ? (sl.x - 0.5) * viewW : base.x;
    const by = sl ? (0.5 - sl.y) * viewH : base.y;
    const bs = sl ? Math.min(0.62, (sl.w * viewW * 0.9) / 6) : base.s;
    const targetX = bx + p * 3.2 + pointer.current.x * 0.45;
    const targetY = by + Math.sin(t * 0.8) * 0.1 + p * 3.4 - pointer.current.y * 0.3;
    g.position.x += (targetX - g.position.x) * 0.06;
    g.position.y += (targetY - g.position.y) * 0.06;
    g.scale.setScalar(g.scale.x + (bs - g.scale.x) * 0.08);
    g.rotation.set(
      0.26 + Math.sin(t * 0.55) * 0.05 + pointer.current.x * 0.12, // roll
      -0.42 + pointer.current.x * 0.08, // heading toward the viewer
      0.3 + Math.sin(t * 0.8 + 1) * 0.025 + p * 0.12, // nose up: climbing
    );
  });

  return (
    <group ref={group} position={[base.x, base.y, 0]} scale={base.s}>
      {/* the procedural jet holds the spot while the 737 model loads */}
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
  );
}

export function CareerClimb({ className, slot }: { className?: string; slot?: RefObject<HeroSlot | null> }) {
  return (
    <SceneCanvas className={className} camera={{ position: [0, 0, 14], fov: 32 }}>
      <Lights />
      <Stars />
      {/* the deck streams down-left past a climbing aircraft */}
      <group rotation-z={0.36}>
        <Clouds count={36} speed={2.1} band={CLOUD_BAND} />
      </group>
      <Suspense fallback={null}>
        <ClimbingJet slot={slot} />
      </Suspense>
    </SceneCanvas>
  );
}

/* ── Intro: the same jet glides in beside the copy ───────── */

/** Scroll progress written by the DOM wrapper: arrival 0→1, then drift 0→1 across the section. */
export type Arrival = { arrive: number; drift: number };

const easeOut = (x: number) => 1 - Math.pow(1 - x, 3);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

function ArrivingJet({ progress }: { progress: RefObject<Arrival> }) {
  const group = useRef<Group>(null);
  const shadow = useRef<Mesh>(null);
  const shadowTex = useMemo(() => makeDotTexture(), []);
  const { size } = useThree();
  const pointer = useRef({ x: 0, y: 0 });
  const reduced = useMemo(() => prefersReducedMotion(), []);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      pointer.current.x = e.clientX / window.innerWidth - 0.5;
      pointer.current.y = e.clientY / window.innerHeight - 0.5;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, []);

  // world units visible at z = 0 (camera z = 14, fov 32)
  const viewH = 2 * 14 * Math.tan((32 / 2) * (Math.PI / 180));
  const viewW = (viewH * size.width) / size.height;
  const s = Math.min(1.25, viewW * 0.12, viewH * 0.17);
  // enters high on the left, banked, descending; settles level in the middle
  const from = { x: -viewW / 2 - 4 * s, y: viewH * 0.3 };
  const to = { x: size.width >= 1024 ? viewW * 0.04 : 0, y: -viewH * 0.02 };

  useFrame((state) => {
    const g = group.current;
    if (!g) return;
    const t = state.clock.elapsedTime;
    const { arrive, drift } = progress.current;
    const e = reduced ? 1 : easeOut(arrive);
    const x = mix(from.x, to.x, e) + drift * 0.6 + pointer.current.x * 0.35;
    const y = mix(from.y, to.y, e) + Math.sin(t * 0.8) * 0.09 * e - drift * 0.25 - pointer.current.y * 0.2;
    const k = reduced ? 1 : 0.08;
    g.position.x += (x - g.position.x) * k;
    g.position.y += (y - g.position.y) * k;
    g.rotation.set(
      mix(0.95, 0.34, e) + Math.sin(t * 0.55) * 0.04 * e + pointer.current.x * 0.1, // roll out of the turn
      mix(-0.12, -0.55, e) + pointer.current.x * 0.08, // swing toward the viewer
      mix(-0.2, 0.05, e) + Math.sin(t * 0.8 + 1) * 0.02, // descend, then level off
    );

    // soft shadow on the panel, firming up as the jet settles
    const sh = shadow.current;
    if (sh) {
      sh.position.x = g.position.x - 0.2 * s;
      sh.position.y = to.y - 1.55 * s;
      (sh.material as MeshBasicMaterial).opacity = 0.2 * e;
    }
  });

  return (
    <>
      <mesh ref={shadow} position={[from.x, to.y - 1.55 * s, -1.5]} scale={[5.2 * s, 0.7 * s, 1]}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={shadowTex} color="#1b2044" transparent opacity={0} depthWrite={false} />
      </mesh>
      <group ref={group} position={[reduced ? to.x : from.x, reduced ? to.y : from.y, 0]} scale={s}>
        <Suspense fallback={<Airliner />}>
          <AvtJet />
        </Suspense>
      </group>
    </>
  );
}

export function CareerArrival({ className, progress }: { className?: string; progress: RefObject<Arrival> }) {
  return (
    <SceneCanvas className={className} camera={{ position: [0, 0, 14], fov: 32 }}>
      <Lights />
      <Suspense fallback={null}>
        <ArrivingJet progress={progress} />
      </Suspense>
    </SceneCanvas>
  );
}

/* ── Openings: a world of routes leaving Istanbul ────────── */

const HUB = { lat: 41.0, lon: 29.0 }; // Istanbul HQ
// branches first (Antalya, Dubai, London), then the wider network
const ROUTES = [
  { lat: 36.9, lon: 30.7 },
  { lat: 25.2, lon: 55.3 },
  { lat: 51.5, lon: -0.1 },
  { lat: 40.7, lon: -74.0 },
  { lat: 1.35, lon: 103.8 },
  { lat: 35.7, lon: 139.7 },
  { lat: -26.2, lon: 28.0 },
  { lat: -23.5, lon: -46.6 },
  { lat: 55.8, lon: 37.6 },
  { lat: 28.6, lon: 77.2 },
  { lat: 48.9, lon: 2.35 },
  { lat: 30.0, lon: 31.2 },
];
const R = 2;
const SKY = new Color("#67bad5");
const CORAL = new Color("#ff5a5f");
// Euler XYZ that turns Istanbul toward the camera, a little above centre
const FACE_YAW = -2.08;
const FACE_TILT = 0.5;

/** Great-circle route a→b lifted off the surface; long hauls stay low. */
function route(a: Vector3, b: Vector3, segments = 72): Vector3[] {
  const ua = a.clone().normalize();
  const ub = b.clone().normalize();
  const omega = ua.angleTo(ub);
  const sin = Math.sin(omega) || 1;
  const lift = Math.min(0.26, 0.04 + omega * 0.12);
  return Array.from({ length: segments + 1 }, (_, i) => {
    const t = i / segments;
    return ua
      .clone()
      .multiplyScalar(Math.sin((1 - t) * omega) / sin)
      .add(ub.clone().multiplyScalar(Math.sin(t * omega) / sin))
      .normalize()
      .multiplyScalar(R * (1.004 + lift * Math.sin(Math.PI * t)));
  });
}

/** Latitude / longitude lines every 20°. */
function graticule() {
  const pos: number[] = [];
  const seg = (a: Vector3, b: Vector3) => pos.push(a.x, a.y, a.z, b.x, b.y, b.z);
  for (let lat = -60; lat <= 60; lat += 20)
    for (let lon = -180; lon < 180; lon += 5) seg(latLonToVec3(lat, lon, R * 1.001), latLonToVec3(lat, lon + 5, R * 1.001));
  for (let lon = -180; lon < 180; lon += 20)
    for (let lat = -80; lat < 80; lat += 5) seg(latLonToVec3(lat, lon, R * 1.001), latLonToVec3(lat + 5, lon, R * 1.001));
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  return new LineSegments(g, new LineBasicMaterial({ color: "#5d6fae", transparent: true, opacity: 0.22 }));
}

function Globe() {
  const group = useRef<Group>(null);
  const pulses = useRef<Points>(null);
  const pointer = useRef({ x: 0, y: 0 });
  const tex = useMemo(() => makeDotTexture(), []);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      pointer.current.x = e.clientX / window.innerWidth - 0.5;
      pointer.current.y = e.clientY / window.innerHeight - 0.5;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, []);

  const grid = useMemo(() => graticule(), []);
  const ring = useRef<Mesh>(null);
  const shell = useMemo(() => {
    const pts = fibonacciSphere(2200, R * 1.002);
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(pts.flatMap((v) => [v.x, v.y, v.z])), 3));
    return g;
  }, []);

  const hub = useMemo(() => latLonToVec3(HUB.lat, HUB.lon, R), []);
  const beacon = useMemo(
    () => ({
      pos: hub.clone().multiplyScalar(1.006),
      facing: new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), hub.clone().normalize()),
    }),
    [hub],
  );
  const arcs = useMemo(
    () => ROUTES.map((c) => route(hub, latLonToVec3(c.lat, c.lon, R))),
    [hub],
  );
  const arcLines = useMemo(
    () =>
      arcs.map((pts, i) => {
        const g = new BufferGeometry();
        g.setAttribute("position", new BufferAttribute(new Float32Array(pts.flatMap((v) => [v.x, v.y, v.z])), 3));
        const branch = i < 3;
        return new Line(g, new LineBasicMaterial({ color: branch ? CORAL : SKY, transparent: true, opacity: branch ? 0.95 : 0.6, blending: AdditiveBlending }));
      }),
    [arcs],
  );
  const ends = useMemo(() => {
    const pts = [hub, ...ROUTES.map((c) => latLonToVec3(c.lat, c.lon, R * 1.01))];
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(pts.flatMap((v) => [v.x, v.y, v.z])), 3));
    const col = new Float32Array(pts.length * 3);
    pts.forEach((_, i) => col.set(i <= 3 ? [CORAL.r, CORAL.g, CORAL.b] : [SKY.r, SKY.g, SKY.b], i * 3));
    g.setAttribute("color", new BufferAttribute(col, 3));
    return g;
  }, [hub]);
  const pulseGeo = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(arcs.length * 2 * 3), 3));
    return g;
  }, [arcs]);

  const tmp = useMemo(() => new Vector3(), []);
  useFrame((state) => {
    const g = group.current;
    if (!g) return;
    const t = state.clock.elapsedTime;
    // sway around Istanbul so the routes stay in view
    const yaw = FACE_YAW + Math.sin(t * 0.16) * 0.55 + pointer.current.x * 0.3;
    g.rotation.y += (yaw - g.rotation.y) * 0.04;
    g.rotation.x += (FACE_TILT + pointer.current.y * 0.2 - g.rotation.x) * 0.04;

    // hub beacon
    const r = ring.current;
    if (r) {
      const u = (t * 0.6) % 1;
      r.scale.setScalar(1 + u * 3);
      (r.material as MeshBasicMaterial).opacity = 0.7 * (1 - u);
    }

    // two pulses per route, flying out from Istanbul
    const attr = pulseGeo.getAttribute("position") as BufferAttribute;
    arcs.forEach((pts, i) => {
      for (let k = 0; k < 2; k++) {
        const u = (t * 0.22 + i * 0.137 + k * 0.5) % 1;
        const f = u * (pts.length - 1);
        const a = Math.floor(f);
        tmp.copy(pts[a]).lerp(pts[Math.min(a + 1, pts.length - 1)], f - a);
        attr.setXYZ(i * 2 + k, tmp.x, tmp.y, tmp.z);
      }
    });
    attr.needsUpdate = true;
    if (pulses.current) (pulses.current.material as PointsMaterial).opacity = 0.85 + Math.sin(t * 4) * 0.1;
  });

  return (
    // start with Istanbul turned toward the camera
    <group ref={group} rotation={[FACE_TILT, FACE_YAW, 0]}>
      <mesh>
        <sphereGeometry args={[R * 0.99, 64, 64]} />
        <meshBasicMaterial color="#151b42" transparent opacity={0.85} />
      </mesh>
      <primitive object={grid} />
      <points geometry={shell}>
        <pointsMaterial map={tex} size={0.05} color="#8fa6dc" transparent opacity={0.6} depthWrite={false} />
      </points>
      <mesh ref={ring} position={beacon.pos} quaternion={beacon.facing}>
        <ringGeometry args={[0.06, 0.075, 40]} />
        <meshBasicMaterial color={CORAL} transparent side={DoubleSide} depthWrite={false} />
      </mesh>
      {arcLines.map((l, i) => (
        <primitive key={i} object={l} />
      ))}
      <points geometry={ends}>
        <pointsMaterial map={tex} size={0.22} vertexColors transparent depthWrite={false} blending={AdditiveBlending} />
      </points>
      <points ref={pulses} geometry={pulseGeo}>
        <pointsMaterial map={tex} size={0.16} color="#ffffff" transparent depthWrite={false} blending={AdditiveBlending} />
      </points>
      {/* atmosphere rim */}
      <mesh scale={1.12}>
        <sphereGeometry args={[R, 48, 48]} />
        <meshBasicMaterial color="#67bad5" transparent opacity={0.05} depthWrite={false} />
      </mesh>
    </group>
  );
}

function Orbit() {
  const ref = useRef<Group>(null);
  useFrame((state) => {
    if (ref.current) ref.current.rotation.y = state.clock.elapsedTime * 0.35;
  });
  return (
    <group rotation={[1.2, 0, 0.35]}>
      <mesh>
        <torusGeometry args={[R * 1.42, 0.004, 8, 160]} />
        <meshBasicMaterial color="#a6abcd" transparent opacity={0.35} />
      </mesh>
      <group ref={ref}>
        {/* a small jet on a lap of the planet */}
        <group position={[R * 1.42, 0, 0]} rotation={[Math.PI / 2, 0, Math.PI / 2]} scale={0.07}>
          <AvtJet />
        </group>
      </group>
    </group>
  );
}

export function CareerNetwork({ className }: { className?: string }) {
  return (
    <SceneCanvas className={className} camera={{ position: [0, 0, 9], fov: 38 }}>
      <Lights />
      <Globe />
      <Suspense fallback={null}>
        <Orbit />
      </Suspense>
    </SceneCanvas>
  );
}
