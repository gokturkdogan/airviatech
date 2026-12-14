"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef } from "react";
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  type Group,
  Line,
  LineBasicMaterial,
  LineSegments,
  type Mesh,
  type MeshBasicMaterial,
  type Points,
  type PointsMaterial,
  Vector3,
} from "three";
import { Airliner } from "./Airliner";
import { AvtJet } from "./AvtJet";
import { makeDotTexture, seeded } from "./Career";
import SceneCanvas from "./SceneCanvas";
import { Lights } from "./Sky";

const TAU = Math.PI * 2;
const CAMERA = { position: [0, 0, 14] as [number, number, number], fov: 32 };
// world units visible at z = 0 (camera z = 14, fov 32)
const VIEW_H = 2 * 14 * Math.tan((32 / 2) * (Math.PI / 180));
const SKY = new Color("#67bad5");
const CORAL = new Color("#ff5a5f");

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

function lineGeometry(points: Vector3[]) {
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(points.flatMap((v) => [v.x, v.y, v.z])), 3));
  return g;
}

/* ── Hero: the jet over a radar scope of 900+ airlines ─────
   Aviate (the jet), Navigate (the sweep), Communicate (links
   from the direct-connect airlines up to the aircraft).        */

const RADAR_R = 3;
const BLIPS = 900;
const SWEEP_SPEED = 0.85; // rad/s
const SWEEP_SPAN = 1.15; // rad of afterglow behind the beam
const LINKS = 6;
const LINK_LIFE = 1.6; // s

/** Fan behind the beam: bright at the leading edge, fading to nothing. */
function sweepGeometry(r: number, span: number, seg = 56) {
  const pos: number[] = [];
  const col: number[] = [];
  for (let i = 0; i < seg; i++) {
    const a0 = (-span * i) / seg;
    const a1 = (-span * (i + 1)) / seg;
    const f0 = Math.pow(1 - i / seg, 2.2) * 0.55;
    const f1 = Math.pow(1 - (i + 1) / seg, 2.2) * 0.55;
    pos.push(0, 0, 0, r * Math.cos(a0), r * Math.sin(a0), 0, r * Math.cos(a1), r * Math.sin(a1), 0);
    col.push(SKY.r * f0 * 0.5, SKY.g * f0 * 0.5, SKY.b * f0 * 0.5);
    col.push(SKY.r * f0, SKY.g * f0, SKY.b * f0, SKY.r * f1, SKY.g * f1, SKY.b * f1);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("color", new BufferAttribute(new Float32Array(col), 3));
  return g;
}

/** Spokes every 30° and a tick ring every 5°. */
function scopeLines(r: number) {
  const pos: number[] = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    pos.push(0, 0, 0, r * Math.cos(a), r * Math.sin(a), 0);
  }
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * TAU;
    const k = i % 6 === 0 ? 1.07 : 1.035;
    pos.push(r * Math.cos(a), r * Math.sin(a), 0, r * k * Math.cos(a), r * k * Math.sin(a), 0);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  return new LineSegments(g, new LineBasicMaterial({ color: "#9fb4e6", transparent: true, opacity: 0.2 }));
}

type Link = { line: Line; life: number; from: Vector3 };

function RadarRig() {
  const { size } = useThree();
  const pointer = usePointer();
  const rig = useRef<Group>(null);
  const radar = useRef<Group>(null);
  const beam = useRef<Group>(null);
  const jet = useRef<Group>(null);
  const blipPoints = useRef<Points>(null);
  const heads = useRef<Points>(null);
  const tex = useMemo(() => makeDotTexture(), []);
  const lines = useMemo(() => scopeLines(RADAR_R), []);
  const fan = useMemo(() => sweepGeometry(RADAR_R, SWEEP_SPAN), []);
  const beamLine = useMemo(
    () => lineGeometry([new Vector3(0, 0, 0.01), new Vector3(RADAR_R * 1.02, 0, 0.01)]),
    [],
  );

  // one dot per airline; ~6 % are direct (NDC) connections, drawn in coral
  const blips = useMemo(() => {
    const rnd = seeded(41);
    const pos = new Float32Array(BLIPS * 3);
    const col = new Float32Array(BLIPS * 3);
    const angle = new Float32Array(BLIPS);
    const base: Color[] = [];
    const direct: number[] = [];
    for (let i = 0; i < BLIPS; i++) {
      const a = rnd() * TAU;
      const r = RADAR_R * (0.1 + 0.9 * Math.sqrt(rnd()));
      pos.set([r * Math.cos(a), r * Math.sin(a), 0.02], i * 3);
      angle[i] = a;
      const isDirect = rnd() < 0.06;
      if (isDirect) direct.push(i);
      base.push(isDirect ? CORAL.clone() : SKY.clone().lerp(new Color("#ffffff"), rnd() * 0.5));
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(pos, 3));
    g.setAttribute("color", new BufferAttribute(col, 3));
    return { geo: g, angle, base, direct, pos };
  }, []);

  const links = useMemo<Link[]>(
    () =>
      Array.from({ length: LINKS }, () => {
        const g = new BufferGeometry();
        g.setAttribute("position", new BufferAttribute(new Float32Array(25 * 3), 3));
        const line = new Line(g, new LineBasicMaterial({ color: CORAL, transparent: true, opacity: 0, blending: AdditiveBlending }));
        return { line, life: 1, from: new Vector3() };
      }),
    [],
  );
  const headGeo = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(LINKS * 3), 3));
    return g;
  }, []);

  const desktop = size.width >= 1024;
  const viewW = (VIEW_H * size.width) / size.height;
  const layout = desktop
    ? { x: viewW * 0.25, y: -0.55, s: Math.min(0.82, viewW * 0.064) }
    : { x: 0, y: VIEW_H * (0.5 - 290 / size.height), s: Math.min(0.6, viewW * 0.15) };
  // point sprites ignore the rig's scale, so size them with it
  const dot = layout.s / 0.8;

  const last = useRef(0);
  const tmp = useMemo(() => ({ a: new Vector3(), b: new Vector3(), c: new Vector3(), p: new Vector3() }), []);

  useFrame((state, dt) => {
    const t = state.clock.elapsedTime;
    const p = climb();
    const g = rig.current;
    const r = radar.current;
    const j = jet.current;
    if (!g || !r || !j) return;

    // rig drifts with the pointer and sinks away as the page climbs
    g.position.x += (layout.x + pointer.current.x * 0.25 - g.position.x) * 0.05;
    g.position.y += (layout.y - p * 1.6 - pointer.current.y * 0.15 - g.position.y) * 0.05;
    r.rotation.x = -1.12 + pointer.current.y * 0.08;
    r.rotation.y = pointer.current.x * 0.12;

    // beam + afterglow on the blips it has swept
    const sweep = (t * SWEEP_SPEED) % TAU;
    if (beam.current) beam.current.rotation.z = sweep;
    const col = blips.geo.getAttribute("color") as BufferAttribute;
    for (let i = 0; i < BLIPS; i++) {
      const d = (((sweep - blips.angle[i]) % TAU) + TAU) % TAU;
      const glow = 0.22 + 0.78 * Math.exp(-d * 2.4);
      const c = blips.base[i];
      col.setXYZ(i, c.r * glow, c.g * glow, c.b * glow);
    }
    col.needsUpdate = true;

    // the jet holds station over the scope, nose up as the page climbs
    j.position.set(0.25, RADAR_R * 0.62 + Math.sin(t * 0.8) * 0.08 + p * 1.8, 0.4);
    j.rotation.set(
      0.24 + Math.sin(t * 0.55) * 0.05 + pointer.current.x * 0.12,
      -0.5 + pointer.current.x * 0.1,
      0.06 + Math.sin(t * 0.8 + 1) * 0.025 + p * 0.2,
    );

    // a direct-connect airline swept by the beam calls the aircraft
    const prev = last.current;
    last.current = sweep;
    r.updateMatrix();
    for (const i of blips.direct) {
      const a = blips.angle[i];
      const dNow = (((sweep - a) % TAU) + TAU) % TAU;
      const dPrev = (((prev - a) % TAU) + TAU) % TAU;
      if (dNow >= dPrev) continue;
      const free = links.find((l) => l.life >= 1);
      if (!free) break;
      free.life = 0;
      free.from.set(blips.pos[i * 3], blips.pos[i * 3 + 1], 0.02).applyMatrix4(r.matrix);
    }

    const headPos = headGeo.getAttribute("position") as BufferAttribute;
    links.forEach((l, k) => {
      const mat = l.line.material as LineBasicMaterial;
      if (l.life >= 1) {
        mat.opacity = 0;
        headPos.setXYZ(k, 0, -999, 0);
        return;
      }
      l.life = Math.min(1, l.life + dt / LINK_LIFE);
      // curve from the blip up to the jet's belly
      tmp.b.copy(j.position).add(tmp.c.set(0, -0.15, 0));
      tmp.a.copy(l.from).lerp(tmp.b, 0.5).add(tmp.c.set(0, 0.6, 0.3));
      const attr = l.line.geometry.getAttribute("position") as BufferAttribute;
      const grow = Math.min(1, l.life * 2.2);
      for (let s = 0; s <= 24; s++) {
        const u = (s / 24) * grow;
        tmp.p
          .copy(l.from)
          .multiplyScalar((1 - u) * (1 - u))
          .addScaledVector(tmp.a, 2 * u * (1 - u))
          .addScaledVector(tmp.b, u * u);
        attr.setXYZ(s, tmp.p.x, tmp.p.y, tmp.p.z);
        if (s === 24) headPos.setXYZ(k, tmp.p.x, tmp.p.y, tmp.p.z);
      }
      attr.needsUpdate = true;
      mat.opacity = 0.85 * Math.sin(Math.PI * Math.min(1, l.life * 1.1));
    });
    headPos.needsUpdate = true;
    if (heads.current) (heads.current.material as PointsMaterial).opacity = 0.9;
  });

  return (
    <group ref={rig} position={[layout.x, layout.y, 0]} scale={layout.s}>
      <group ref={radar} rotation-x={-1.12}>
        <mesh>
          <circleGeometry args={[RADAR_R, 96]} />
          <meshBasicMaterial color="#141a3d" transparent opacity={0.55} depthWrite={false} />
        </mesh>
        {[0.25, 0.5, 0.75, 1].map((k) => (
          <mesh key={k}>
            <ringGeometry args={[RADAR_R * k - 0.012, RADAR_R * k + 0.012, 128]} />
            <meshBasicMaterial color="#67bad5" transparent opacity={k === 1 ? 0.55 : 0.25} side={DoubleSide} depthWrite={false} />
          </mesh>
        ))}
        <primitive object={lines} />
        <group ref={beam}>
          <mesh geometry={fan}>
            <meshBasicMaterial vertexColors transparent blending={AdditiveBlending} depthWrite={false} side={DoubleSide} />
          </mesh>
          <lineSegments geometry={beamLine}>
            <lineBasicMaterial color="#cfefff" transparent opacity={0.9} />
          </lineSegments>
        </group>
        <points ref={blipPoints} geometry={blips.geo}>
          <pointsMaterial map={tex} size={0.2 * dot} vertexColors transparent depthWrite={false} blending={AdditiveBlending} />
        </points>
      </group>

      {links.map((l, i) => (
        <primitive key={i} object={l.line} />
      ))}
      <points ref={heads} geometry={headGeo}>
        <pointsMaterial map={tex} size={0.3 * dot} color="#ffd0d1" transparent depthWrite={false} blending={AdditiveBlending} />
      </points>

      <group ref={jet} position={[0.25, RADAR_R * 0.62, 0.4]} scale={0.62}>
        <Suspense fallback={<Airliner />}>
          <AvtJet />
        </Suspense>
      </group>
    </group>
  );
}

export function FeaturesRadar({ className }: { className?: string }) {
  return (
    <SceneCanvas className={className} camera={CAMERA}>
      <Lights />
      <RadarRig />
    </SceneCanvas>
  );
}

/* ── Agency tools: one IATA account, many sub-agencies ───── */

const AGENCIES = 6;
const LEAVES = 3;
const HUB_R = 2.1;
const LEAF_R = 3.35;

function HubRig() {
  const { size } = useThree();
  const pointer = usePointer();
  const spin = useRef<Group>(null);
  const beacon = useRef<Mesh>(null);
  const pulses = useRef<Points>(null);
  const tex = useMemo(() => makeDotTexture(), []);

  const net = useMemo(() => {
    const agencies: Vector3[] = [];
    const leaves: Vector3[] = [];
    const links: [Vector3, Vector3][] = [];
    const center = new Vector3();
    for (let i = 0; i < AGENCIES; i++) {
      const a = (i / AGENCIES) * TAU;
      const p = new Vector3(Math.cos(a) * HUB_R, Math.sin(a) * HUB_R, 0);
      agencies.push(p);
      links.push([center, p]);
      for (let k = 0; k < LEAVES; k++) {
        const b = a + (k - 1) * 0.28;
        const q = new Vector3(Math.cos(b) * LEAF_R, Math.sin(b) * LEAF_R, 0);
        leaves.push(q);
        links.push([p, q]);
      }
    }
    // the ring that ties sub-agencies together on one platform
    const ring: Vector3[] = Array.from({ length: 129 }, (_, i) => {
      const a = (i / 128) * TAU;
      return new Vector3(Math.cos(a) * HUB_R, Math.sin(a) * HUB_R, 0);
    });
    const seg = new BufferGeometry();
    seg.setAttribute("position", new BufferAttribute(new Float32Array(links.flatMap(([a, b]) => [a.x, a.y, a.z, b.x, b.y, b.z])), 3));
    const pulseGeo = new BufferGeometry();
    pulseGeo.setAttribute("position", new BufferAttribute(new Float32Array(links.length * 3), 3));
    return { agencies, leaves, links, seg, ring: lineGeometry(ring), pulseGeo };
  }, []);

  const viewW = (VIEW_H * size.width) / size.height;
  const s = Math.min(0.95, (viewW * 0.9) / (LEAF_R * 2.3), VIEW_H / (LEAF_R * 2.1));
  const tmp = useMemo(() => new Vector3(), []);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const g = spin.current;
    if (g) {
      g.rotation.z = t * 0.08;
      g.parent!.rotation.x = -0.95 - pointer.current.y * 0.12;
      g.parent!.rotation.y = pointer.current.x * 0.15;
    }
    const r = beacon.current;
    if (r) {
      const u = (t * 0.55) % 1;
      r.scale.setScalar(1 + u * 3.2);
      (r.material as MeshBasicMaterial).opacity = 0.55 * (1 - u);
    }
    // transactions flow out to the agencies and back up to the account
    const attr = net.pulseGeo.getAttribute("position") as BufferAttribute;
    net.links.forEach(([a, b], i) => {
      const raw = (t * 0.35 + i * 0.173) % 1;
      const u = i % 2 ? raw : 1 - raw;
      tmp.copy(a).lerp(b, u);
      attr.setXYZ(i, tmp.x, tmp.y, tmp.z + 0.02);
    });
    attr.needsUpdate = true;
  });

  return (
    <group scale={s} rotation-x={-0.95}>
      <group ref={spin}>
        <lineSegments geometry={net.seg}>
          <lineBasicMaterial color="#8ea2dc" transparent opacity={0.35} />
        </lineSegments>
        <line>
          <primitive object={net.ring} attach="geometry" />
          <lineBasicMaterial color="#67bad5" transparent opacity={0.6} />
        </line>
        {net.agencies.map((p, i) => (
          <mesh key={`a${i}`} position={p}>
            <sphereGeometry args={[0.2, 24, 24]} />
            <meshStandardMaterial color="#67bad5" roughness={0.35} metalness={0.1} />
          </mesh>
        ))}
        {net.leaves.map((p, i) => (
          <mesh key={`l${i}`} position={p}>
            <sphereGeometry args={[0.1, 16, 16]} />
            <meshStandardMaterial color="#a6abcd" roughness={0.5} />
          </mesh>
        ))}
        <points ref={pulses} geometry={net.pulseGeo}>
          <pointsMaterial map={tex} size={0.34} color={CORAL} transparent depthWrite={false} blending={AdditiveBlending} />
        </points>
      </group>
      {/* the IATA account at the centre */}
      <mesh position-z={0.25}>
        <octahedronGeometry args={[0.42, 0]} />
        <meshStandardMaterial color={CORAL} roughness={0.3} metalness={0.15} flatShading />
      </mesh>
      <mesh ref={beacon}>
        <ringGeometry args={[0.45, 0.5, 48]} />
        <meshBasicMaterial color={CORAL} transparent side={DoubleSide} depthWrite={false} />
      </mesh>
    </group>
  );
}

export function FeaturesHub({ className }: { className?: string }) {
  return (
    <SceneCanvas className={className} camera={CAMERA}>
      <Lights />
      <HubRig />
    </SceneCanvas>
  );
}
