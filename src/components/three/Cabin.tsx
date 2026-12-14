"use client";

import { type ThreeEvent, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  type Group,
  type InstancedMesh,
  Line,
  LineDashedMaterial,
  type Mesh,
  type MeshBasicMaterial,
  Object3D,
  Shape,
  Vector3,
} from "three";
import { prefersReducedMotion } from "@/components/motion/useInView";
import { makeDotTexture, seeded } from "./Career";
import SceneCanvas from "./SceneCanvas";
import { Lights } from "./Sky";

/*
 * Top-down cabin of the AirviaTech 737, nose toward +X, left wing toward +Y.
 * Idle, seats get booked and released on their own. Each value-added service
 * (same order as features.ancillaries.items) stages itself on board; seats
 * can also be hovered and picked directly.
 */

const VIEW_H = 2 * 14 * Math.tan((32 / 2) * (Math.PI / 180));
const IDLE = new Color("#3d4880");
const IDLE_BIZ = new Color("#4f5a98");
const SKY = new Color("#67bad5");
const CORAL = new Color("#ff5a5f");
const AMBER = new Color("#f5b453");
const GREEN = new Color("#34d399");
const HOVER = new Color("#ffd0d1");

const ECO_ROWS = 20;
const ECO_PITCH = 0.42;
const ECO_Y = [-1.08, -0.7, -0.32, 0.32, 0.7, 1.08];
const BIZ_ROWS = 3;
const BIZ_PITCH = 0.66;
const BIZ_Y = [-0.92, -0.46, 0.46, 0.92];
const CABIN_TAIL = -4.9;

type V2 = [number, number];
type Seat = { x: number; y: number; s: number; biz: boolean; row: number; h: number };

function cabinSeats(): Seat[] {
  const rnd = seeded(13);
  const seats: Seat[] = [];
  // rows counted from the nose, so boarding can fill front to back
  for (let r = 0; r < ECO_ROWS; r++)
    for (const y of ECO_Y) seats.push({ x: CABIN_TAIL + r * ECO_PITCH, y, s: 1, biz: false, row: BIZ_ROWS + ECO_ROWS - 1 - r, h: rnd() });
  const front = CABIN_TAIL + ECO_ROWS * ECO_PITCH + 0.35;
  for (let r = 0; r < BIZ_ROWS; r++)
    for (const y of BIZ_Y) seats.push({ x: front + r * BIZ_PITCH, y, s: 1.4, biz: true, row: BIZ_ROWS - 1 - r, h: rnd() });
  return seats;
}

const SEATS = cabinSeats();
const seatAt = (x: number, y: number) => SEATS.findIndex((s) => Math.abs(s.x - x) < 0.01 && Math.abs(s.y - y) < 0.01);
const ecoX = (rowFromTail: number) => CABIN_TAIL + rowFromTail * ECO_PITCH;

const FRONT_DOOR: V2 = [5.45, 1.38];
const FWD_GALLEY: V2 = [6.1, 0];
const AFT_GALLEY: V2 = [-5.55, 0];
const FWD_HOLD: V2 = [2.4, -1.5];
const AFT_HOLD: V2 = [-3.2, -1.5];

// seats for special assistance (health, pets) and the unaccompanied minor
const CARE = [seatAt(ecoX(4), 0.32), seatAt(ecoX(11), -0.32), seatAt(ecoX(16), 1.08)];
const MINOR = seatAt(ecoX(19), 0.32);

type Mover = { path: V2[]; count: number; size: [number, number, number]; color: Color; speed: number; pingpong?: boolean };
type Look = { level: number; color: Color; screen: number };
type Ctx = { t: number; mover: Vector3 };
type Service = {
  focus: V2;
  zoom: number;
  markers?: { at: V2; color: Color }[];
  path?: V2[];
  movers?: Mover[];
  seat: (s: Seat, i: number, c: Ctx, out: Look) => void;
};

const off = (out: Look) => {
  out.level = 0;
  out.screen = 0;
};

const SERVICES: Service[] = [
  // Paid seat selection & class upgrades
  {
    focus: [0.4, 0],
    zoom: 1,
    seat: (s, _i, { t }, out) => {
      off(out);
      out.color = s.biz ? SKY : CORAL;
      out.level = s.biz ? 1 : Math.sin(t * 0.9 + s.h * 40) > 0.3 ? 1 : 0;
    },
  },
  // Additional baggage
  {
    focus: [-0.4, -1.3],
    zoom: 1.05,
    markers: [
      { at: AFT_HOLD, color: AMBER },
      { at: FWD_HOLD, color: AMBER },
    ],
    movers: [
      { path: [[-3.2, -5], [-3.2, -1.6]], count: 5, size: [0.32, 0.24, 0.22], color: AMBER, speed: 0.22 },
      { path: [[2.4, -5], [2.4, -1.6]], count: 5, size: [0.32, 0.24, 0.22], color: AMBER, speed: 0.22 },
    ],
    seat: (_s, _i, _c, out) => off(out),
  },
  // Priority boarding & lounge access
  {
    focus: [3.6, 0.9],
    zoom: 1.18,
    markers: [{ at: FRONT_DOOR, color: CORAL }],
    path: [[8.4, 3.8], FRONT_DOOR, [5, 0], [-4.6, 0]],
    movers: [{ path: [[8.4, 3.8], FRONT_DOOR, [5, 0], [-4.6, 0]], count: 7, size: [0.14, 0.14, 0.3], color: CORAL, speed: 0.06 }],
    seat: (s, _i, { t }, out) => {
      off(out);
      out.color = s.biz ? SKY : CORAL;
      out.level = s.biz ? 1 : (t * 2.4) % 30 > s.row ? 1 : 0;
    },
  },
  // Food & beverage
  {
    focus: [0.4, 0],
    zoom: 1,
    markers: [
      { at: FWD_GALLEY, color: AMBER },
      { at: AFT_GALLEY, color: AMBER },
    ],
    movers: [{ path: [[5.3, 0], [-4.6, 0]], count: 1, size: [0.36, 0.26, 0.34], color: AMBER, speed: 0.07, pingpong: true }],
    seat: (s, _i, { mover }, out) => {
      off(out);
      out.color = AMBER;
      out.level = Math.exp(-Math.abs(s.x - mover.x) * 2.2);
    },
  },
  // Ground transportation & in-flight services
  {
    focus: [4.4, 1.6],
    zoom: 1.08,
    markers: [{ at: FRONT_DOOR, color: SKY }],
    path: [[10.8, 4.4], [7.4, 3], [6.3, 2.2]],
    movers: [{ path: [[10.8, 4.4], [7.4, 3], [6.3, 2.2]], count: 1, size: [0.8, 0.42, 0.3], color: SKY, speed: 0.16 }],
    seat: (s, _i, { t }, out) => {
      off(out);
      out.color = SKY;
      out.level = Math.sin(t * 1.4 + s.h * 60) > 0.75 ? 1 : 0;
    },
  },
  // Onboard shopping & entertainment: every seat-back screen comes on
  {
    focus: [0.4, 0],
    zoom: 1,
    seat: (s, _i, { t }, out) => {
      off(out);
      out.color = SKY;
      out.screen = 0.6 + 0.4 * Math.sin(t * 3 + s.h * 30);
    },
  },
  // Health services & pet travel support
  {
    focus: [0, 0],
    zoom: 1,
    markers: CARE.map((i) => ({ at: [SEATS[i].x, SEATS[i].y] as V2, color: GREEN })),
    seat: (_s, i, _c, out) => {
      off(out);
      out.color = GREEN;
      out.level = CARE.includes(i) ? 1 : 0;
    },
  },
  // Unaccompanied minor assistance: escorted from the door to the seat
  {
    focus: [3.8, 0.6],
    zoom: 1.3,
    markers: [{ at: [SEATS[MINOR].x, SEATS[MINOR].y], color: CORAL }],
    path: [FRONT_DOOR, [4.7, 0], [SEATS[MINOR].x + 0.1, 0], [SEATS[MINOR].x, SEATS[MINOR].y]],
    movers: [
      {
        path: [FRONT_DOOR, [4.7, 0], [SEATS[MINOR].x + 0.1, 0], [SEATS[MINOR].x, SEATS[MINOR].y]],
        count: 2,
        size: [0.15, 0.15, 0.3],
        color: CORAL,
        speed: 0.09,
      },
    ],
    seat: (_s, i, _c, out) => {
      off(out);
      out.color = CORAL;
      out.level = i === MINOR ? 1 : 0;
    },
  },
];

/** Point at fraction u along a polyline (by length). */
function along(path: V2[], u: number, out: Vector3) {
  let total = 0;
  for (let k = 1; k < path.length; k++) total += Math.hypot(path[k][0] - path[k - 1][0], path[k][1] - path[k - 1][1]);
  let d = u * total;
  for (let k = 1; k < path.length; k++) {
    const [ax, ay] = path[k - 1];
    const [bx, by] = path[k];
    const len = Math.hypot(bx - ax, by - ay);
    if (d <= len || k === path.length - 1) {
      const f = len ? Math.min(1, d / len) : 0;
      return out.set(ax + (bx - ax) * f, ay + (by - ay) * f, 0);
    }
    d -= len;
  }
  return out.set(path[0][0], path[0][1], 0);
}

/** Top-down fuselage outline, nose toward +X. */
function fuselageShape() {
  const w = 1.5;
  const body = new Shape();
  body.moveTo(-6.6, 0);
  body.quadraticCurveTo(-6.4, w * 0.7, -5.4, w);
  body.lineTo(4.4, w);
  body.quadraticCurveTo(6.6, w * 0.95, 7.0, 0);
  body.quadraticCurveTo(6.6, -w * 0.95, 4.4, -w);
  body.lineTo(-5.4, -w);
  body.quadraticCurveTo(-6.4, -w * 0.7, -6.6, 0);
  return body;
}

function lineGeometry(points: Vector3[]) {
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(points.flatMap((v) => [v.x, v.y, v.z])), 3));
  return g;
}

function wingLines() {
  const w = 1.5;
  const side = (k: 1 | -1) => [new Vector3(1.2, k * w, 0), new Vector3(-1.3, k * 5.4, 0), new Vector3(-2.3, k * 5.4, 0), new Vector3(-1.4, k * w, 0)];
  const tail = (k: 1 | -1) => [new Vector3(-4.8, k * w * 0.85, 0), new Vector3(-6.2, k * 2.6, 0), new Vector3(-6.7, k * 2.6, 0), new Vector3(-6.2, k * 0.5, 0)];
  return [side(1), side(-1), tail(1), tail(-1)].map(lineGeometry);
}

const MARKERS = 4;
const MOVERS = 14;
const PATH_PTS = 8;

function CabinRig({ active }: { active: number | null }) {
  const { size, invalidate } = useThree();
  const reduced = useMemo(() => prefersReducedMotion(), []);
  const pointer = useRef({ x: 0, y: 0 });
  const tilt = useRef<Group>(null);
  const focus = useRef<Group>(null);
  const cushions = useRef<InstancedMesh>(null);
  const backs = useRef<InstancedMesh>(null);
  const movers = useRef<InstancedMesh>(null);
  const markers = useRef<(Group | null)[]>([]);
  const n = SEATS.length;

  const tex = useMemo(() => makeDotTexture(), []);
  const body = useMemo(() => fuselageShape(), []);
  const outline = useMemo(() => lineGeometry(body.getPoints(48).map((p) => new Vector3(p.x, p.y, 0))), [body]);
  const wings = useMemo(() => wingLines(), []);
  const windows = useMemo(() => {
    const pts: number[] = [];
    for (let x = -4.8; x <= 4.2; x += 0.42) pts.push(x, 1.38, 0.05, x, -1.38, 0.05);
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(pts), 3));
    return g;
  }, []);
  const guide = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(PATH_PTS * 3), 3));
    const l = new Line(g, new LineDashedMaterial({ color: "#ffffff", dashSize: 0.12, gapSize: 0.1, transparent: true, opacity: 0 }));
    return l;
  }, []);

  const state = useMemo(() => {
    const rnd = seeded(5);
    return {
      rnd,
      level: new Float32Array(n),
      target: new Float32Array(n),
      until: Float32Array.from({ length: n }, () => rnd() * 6),
      screen: new Float32Array(n),
      lift: new Float32Array(n),
      picked: new Uint8Array(n),
      tint: SEATS.map((s) => (s.biz ? IDLE_BIZ : IDLE).clone()),
      hovered: -1,
    };
  }, [n]);
  const tmp = useMemo(
    () => ({ dummy: new Object3D(), color: new Color(), back: new Color(), look: { level: 0, color: CORAL, screen: 0 } as Look, ctx: { t: 0, mover: new Vector3() } as Ctx, v: new Vector3() }),
    [],
  );

  // pointer tilt
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      pointer.current.x = e.clientX / window.innerWidth - 0.5;
      pointer.current.y = e.clientY / window.innerHeight - 0.5;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, []);

  // the dashed guide for the active service
  useEffect(() => {
    const path = active === null ? undefined : SERVICES[active].path;
    const attr = guide.geometry.getAttribute("position") as BufferAttribute;
    if (path) {
      path.forEach(([x, y], k) => attr.setXYZ(k, x, y, 0.04));
      attr.needsUpdate = true;
      guide.geometry.setDrawRange(0, path.length);
      guide.computeLineDistances();
    }
    (guide.material as LineDashedMaterial).opacity = path ? 0.7 : 0;
    guide.visible = !!path;
    invalidate();
  }, [active, guide, invalidate]);

  useEffect(() => () => void (document.body.style.cursor = ""), []);

  const aspect = size.width / size.height;
  const wide = aspect > 1.05;
  const viewW = VIEW_H * aspect;
  const s = wide ? Math.min(0.62, viewW / 14, VIEW_H / 6.5) : Math.min(0.46, viewW / 13.5);
  const k = reduced ? 1 : 0.08;

  useFrame((frame) => {
    const t = frame.clock.elapsedTime;
    const svc = active === null ? null : SERVICES[active];

    const g = tilt.current;
    if (g) {
      g.rotation.x = -0.82 - pointer.current.y * 0.1;
      g.rotation.y = pointer.current.x * 0.12;
    }
    // bring the service's area of the cabin forward
    const f = focus.current;
    if (f) {
      const z = svc?.zoom ?? 1;
      const [fx, fy] = svc?.focus ?? [0.4, 0];
      f.scale.setScalar(f.scale.x + (z - f.scale.x) * k);
      f.position.x += (-fx * z - f.position.x) * k;
      f.position.y += (-fy * z - f.position.y) * k;
    }

    // movers: bags on the belt, passengers, the trolley, the car
    const mv = movers.current;
    let m = 0;
    tmp.ctx.t = t;
    if (mv) {
      svc?.movers?.forEach((mover) => {
        for (let c = 0; c < mover.count && m < MOVERS; c++, m++) {
          let u = (t * mover.speed + c / mover.count) % 1;
          if (mover.pingpong) u = 1 - Math.abs(1 - 2 * ((t * mover.speed) % 1));
          along(mover.path, u, tmp.v);
          if (c === 0) tmp.ctx.mover.copy(tmp.v);
          tmp.dummy.position.set(tmp.v.x, tmp.v.y, 0.06 + mover.size[2] / 2);
          tmp.dummy.scale.set(...mover.size);
          tmp.dummy.updateMatrix();
          mv.setMatrixAt(m, tmp.dummy.matrix);
          mv.setColorAt(m, mover.color);
        }
      });
      tmp.dummy.scale.setScalar(0);
      tmp.dummy.updateMatrix();
      for (; m < MOVERS; m++) mv.setMatrixAt(m, tmp.dummy.matrix);
      mv.instanceMatrix.needsUpdate = true;
      if (mv.instanceColor) mv.instanceColor.needsUpdate = true;
    }

    // markers pulse over doors, holds, galleys and special seats
    markers.current.forEach((mk, i) => {
      if (!mk) return;
      const def = svc?.markers?.[i];
      mk.visible = !!def;
      if (!def) return;
      mk.position.set(def.at[0], def.at[1], 0.05);
      const ring = mk.children[0] as Mesh;
      const u = (t * 0.8 + i * 0.3) % 1;
      ring.scale.setScalar(1 + u * 2.2);
      const rm = ring.material as MeshBasicMaterial;
      rm.color.copy(def.color);
      rm.opacity = 0.8 * (1 - u);
      ((mk.children[1] as Mesh).material as MeshBasicMaterial).color.copy(def.color);
    });

    // seats
    for (let i = 0; i < n; i++) {
      const st = SEATS[i];
      let target = 0;
      let color = st.biz ? SKY : CORAL;
      let screen = 0;
      if (svc) {
        svc.seat(st, i, tmp.ctx, tmp.look);
        target = tmp.look.level;
        color = tmp.look.color;
        screen = tmp.look.screen;
      } else {
        // idle: seats get booked and released on their own
        if (t > state.until[i]) {
          const on = state.target[i] > 0 ? 0 : state.rnd() < (st.biz ? 0.55 : 0.32) ? 1 : 0;
          state.target[i] = on;
          state.until[i] = t + (on ? 2.5 + state.rnd() * 3 : 1.5 + state.rnd() * 6);
        }
        target = state.target[i];
      }
      if (state.picked[i]) {
        target = 1;
        color = CORAL;
      }
      state.level[i] += (target - state.level[i]) * k;
      state.screen[i] += (screen - state.screen[i]) * k;
      const hov = state.hovered === i ? 1 : 0;
      state.lift[i] += (Math.max(hov, state.picked[i]) - state.lift[i]) * (reduced ? 1 : 0.18);
      state.tint[i].lerp(color, reduced ? 1 : 0.12);
    }

    const c = cushions.current;
    const b = backs.current;
    if (!c || !b) return;
    for (let i = 0; i < n; i++) {
      const st = SEATS[i];
      const lv = state.level[i];
      const up = lv * 0.1 + state.lift[i] * 0.22;
      const w = 0.3 * (st.biz ? 1.25 : 1);
      tmp.dummy.position.set(st.x, st.y, 0.06 + up);
      tmp.dummy.scale.set(0.3 * st.s, w, 0.07);
      tmp.dummy.updateMatrix();
      c.setMatrixAt(i, tmp.dummy.matrix);
      tmp.dummy.position.set(st.x - 0.15 * st.s, st.y, 0.22 + up);
      tmp.dummy.scale.set(0.07, w, 0.32 * (st.biz ? 1.15 : 1));
      tmp.dummy.updateMatrix();
      b.setMatrixAt(i, tmp.dummy.matrix);
      tmp.color.copy(st.biz ? IDLE_BIZ : IDLE).lerp(state.tint[i], lv);
      if (state.hovered === i) tmp.color.lerp(HOVER, 0.6);
      c.setColorAt(i, tmp.color);
      tmp.back.copy(tmp.color).lerp(SKY, state.screen[i]);
      b.setColorAt(i, tmp.back);
    }
    c.instanceMatrix.needsUpdate = true;
    b.instanceMatrix.needsUpdate = true;
    if (c.instanceColor) c.instanceColor.needsUpdate = true;
    if (b.instanceColor) b.instanceColor.needsUpdate = true;
  });

  // seats answer the pointer: hover lifts a seat, a click picks it
  const onMove = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    if (e.instanceId === undefined || state.hovered === e.instanceId) return;
    state.hovered = e.instanceId;
    document.body.style.cursor = "pointer";
    invalidate();
  };
  const onOut = () => {
    state.hovered = -1;
    document.body.style.cursor = "";
    invalidate();
  };
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.instanceId === undefined) return;
    state.picked[e.instanceId] ^= 1;
    invalidate();
  };
  const events = { onPointerMove: onMove, onPointerOut: onOut, onClick };

  return (
    <group ref={tilt} scale={s} rotation-x={-0.82}>
      <group rotation-z={wide ? 0.3 : 1.2} position={[0, wide ? 0 : -0.2, 0]}>
        <group ref={focus} position={[-0.4, 0, 0]}>
          <mesh>
            <shapeGeometry args={[body, 48]} />
            <meshBasicMaterial color="#1a2049" transparent opacity={0.85} depthWrite={false} />
          </mesh>
          <lineLoop geometry={outline}>
            <lineBasicMaterial color="#8ea2dc" transparent opacity={0.55} />
          </lineLoop>
          {wings.map((w, i) => (
            <line key={i}>
              <primitive object={w} attach="geometry" />
              <lineBasicMaterial color="#8ea2dc" transparent opacity={0.35} />
            </line>
          ))}
          <points geometry={windows}>
            <pointsMaterial map={tex} size={0.12} color="#9fd6e8" transparent opacity={0.7} depthWrite={false} blending={AdditiveBlending} />
          </points>
          <primitive object={guide} />
          <instancedMesh ref={cushions} args={[undefined, undefined, n]} {...events}>
            <boxGeometry args={[1, 1, 1]} />
            <meshStandardMaterial roughness={0.55} metalness={0.05} />
          </instancedMesh>
          <instancedMesh ref={backs} args={[undefined, undefined, n]} {...events}>
            <boxGeometry args={[1, 1, 1]} />
            <meshStandardMaterial roughness={0.55} metalness={0.05} />
          </instancedMesh>
          <instancedMesh ref={movers} args={[undefined, undefined, MOVERS]}>
            <boxGeometry args={[1, 1, 1]} />
            <meshStandardMaterial roughness={0.45} metalness={0.1} />
          </instancedMesh>
          {Array.from({ length: MARKERS }, (_, i) => (
            <group key={i} ref={(el) => void (markers.current[i] = el)} visible={false}>
              <mesh>
                <ringGeometry args={[0.26, 0.33, 40]} />
                <meshBasicMaterial transparent side={DoubleSide} depthWrite={false} />
              </mesh>
              <mesh position-z={0.01}>
                <circleGeometry args={[0.12, 24]} />
                <meshBasicMaterial side={DoubleSide} />
              </mesh>
            </group>
          ))}
        </group>
      </group>
    </group>
  );
}

export default function FeaturesCabin({ className, active = null }: { className?: string; active?: number | null }) {
  return (
    <SceneCanvas className={className} camera={{ position: [0, 0, 14], fov: 32 }}>
      <Lights />
      <CabinRig active={active} />
    </SceneCanvas>
  );
}
