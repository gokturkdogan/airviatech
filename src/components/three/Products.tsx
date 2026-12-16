"use client";

import { RoundedBox } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { type ReactNode, useEffect, useMemo, useRef } from "react";
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  type Curve,
  CurvePath,
  LineCurve3,
  Mesh,
  TubeGeometry,
  Color,
  DoubleSide,
  Euler,
  type Group,
  InstancedMesh,
  Line,
  LineBasicMaterial,
  LineLoop,
  LineSegments,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  BoxGeometry,
  QuadraticBezierCurve3,
  SRGBColorSpace,
  type Texture,
  Vector3,
} from "three";
import { makeDotTexture, seeded } from "./Career";
import SceneCanvas from "./SceneCanvas";
import { Lights } from "./Sky";

/*
 * One small scene per product for the product page hero, in the site's
 * palette: navy ink, sky and coral light. Every scene sits in a pointer-led
 * <Rig>; per-frame work writes into preallocated buffers only.
 */

const TAU = Math.PI * 2;
const SKY = new Color("#67bad5");
const SKY_SOFT = new Color("#9fd6e8");
const CORAL = new Color("#ff5a5f");
const MUTED = new Color("#333a68");
const INK = "#1d2142";

const smooth = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

let dotTexture: Texture | null = null;
const dot = () => (dotTexture ??= makeDotTexture());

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

const lineMaterial = (color: Color | string, opacity: number) =>
  new LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false });

/** Pointer-led tilt and a slow breathing drift for a whole scene. */
function Rig({ children, rotation, scale = 1, sway = 0.35 }: { children: ReactNode; rotation: [number, number, number]; scale?: number; sway?: number }) {
  const ref = useRef<Group>(null);
  const pointer = usePointer();
  useFrame((state) => {
    const g = ref.current;
    if (!g) return;
    const t = state.clock.elapsedTime;
    g.rotation.x += (rotation[0] + pointer.current.y * sway * 0.5 - g.rotation.x) * 0.05;
    g.rotation.y += (rotation[1] + pointer.current.x * sway + Math.sin(t * 0.25) * 0.07 - g.rotation.y) * 0.05;
    g.position.y = Math.sin(t * 0.8) * 0.06;
  });
  return (
    <group ref={ref} rotation={rotation} scale={scale}>
      {children}
    </group>
  );
}

function Glow({ position = [0, 0, 0], size = 1, color = SKY, opacity = 1 }: { position?: [number, number, number]; size?: number; color?: Color; opacity?: number }) {
  return (
    <sprite position={position} scale={[size, size, 1]}>
      <spriteMaterial map={dot()} color={color} transparent opacity={opacity} blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
    </sprite>
  );
}

function glowPoints(count: number, colors: (i: number) => Color) {
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(count * 3), 3));
  const col = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const c = colors(i);
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute("color", new BufferAttribute(col, 3));
  return g;
}

function GlowPoints({ geometry, size }: { geometry: BufferGeometry; size: number }) {
  return (
    <points geometry={geometry} frustumCulled={false}>
      <pointsMaterial map={dot()} size={size} vertexColors transparent depthWrite={false} blending={AdditiveBlending} toneMapped={false} />
    </points>
  );
}

/** A growing arc between two points: draws in, then fades out. */
type Arc = { line: Line; positions: Float32Array; start: number; from: number; to: number };
const ARC_STEPS = 48;

function makeArc(color: Color) {
  const positions = new Float32Array((ARC_STEPS + 1) * 3);
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(positions, 3));
  g.setDrawRange(0, 0);
  const line = new Line(g, lineMaterial(color, 0.9));
  line.frustumCulled = false;
  return { line, positions, start: -10, from: 0, to: 0 } as Arc;
}

/** Writes a raised quadratic arc a → b into the arc's buffer. */
function writeArc(arc: Arc, ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number) {
  const p = arc.positions;
  for (let i = 0; i <= ARC_STEPS; i++) {
    const f = i / ARC_STEPS;
    const a = (1 - f) * (1 - f);
    const b = 2 * (1 - f) * f;
    const c = f * f;
    p[i * 3] = a * ax + b * cx + c * bx;
    p[i * 3 + 1] = a * ay + b * cy + c * by;
    p[i * 3 + 2] = a * az + b * cz + c * bz;
  }
  (arc.line.geometry.attributes.position as BufferAttribute).needsUpdate = true;
}

/* ── AirviaTech Aggregator: every source pours into one core ── */

const AGG_RINGS = [
  { r: 2.2, tilt: new Euler(1.25, 0, 0.35), speed: 0.22, nodes: 4 },
  { r: 2.7, tilt: new Euler(1.05, 0.95, -0.2), speed: -0.16, nodes: 5 },
  { r: 1.65, tilt: new Euler(0.35, -0.85, 0.6), speed: 0.3, nodes: 3 },
];
const AGG_FLOW = 200;

function Aggregator() {
  const core = useRef<Group>(null);
  const nodeRefs = useRef<(Group | null)[]>([]);
  const nodes = useMemo(
    () =>
      AGG_RINGS.flatMap((ring, k) =>
        Array.from({ length: ring.nodes }, (_, i) => ({
          k,
          a0: (i / ring.nodes) * TAU + k,
          u: new Vector3(1, 0, 0).applyEuler(ring.tilt),
          v: new Vector3(0, 1, 0).applyEuler(ring.tilt),
        })),
      ),
    [],
  );
  const nodePos = useMemo(() => new Float32Array(nodes.length * 3), [nodes]);
  const rings = useMemo(
    () =>
      AGG_RINGS.map((ring) => {
        const pts = Array.from({ length: 97 }, (_, i) => {
          const a = (i / 96) * TAU;
          return new Vector3(Math.cos(a) * ring.r, Math.sin(a) * ring.r, 0);
        });
        const line = new Line(lineGeometry(pts), lineMaterial("#9fb4e6", 0.22));
        line.rotation.copy(ring.tilt);
        return line;
      }),
    [],
  );
  const flow = useMemo(() => {
    const rnd = seeded(5);
    const seeds = Array.from({ length: AGG_FLOW }, () => ({
      node: Math.floor(rnd() * nodes.length),
      off: rnd(),
      speed: 0.3 + rnd() * 0.3,
      lift: (rnd() - 0.5) * 1.4,
    }));
    return { seeds, geometry: glowPoints(AGG_FLOW, (i) => (i % 5 === 0 ? CORAL : SKY_SOFT)) };
  }, [nodes]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    nodes.forEach((n, i) => {
      const ring = AGG_RINGS[n.k];
      const a = n.a0 + t * ring.speed;
      const c = Math.cos(a) * ring.r;
      const s = Math.sin(a) * ring.r;
      const x = n.u.x * c + n.v.x * s;
      const y = n.u.y * c + n.v.y * s;
      const z = n.u.z * c + n.v.z * s;
      nodePos[i * 3] = x;
      nodePos[i * 3 + 1] = y;
      nodePos[i * 3 + 2] = z;
      nodeRefs.current[i]?.position.set(x, y, z);
    });
    const attr = flow.geometry.attributes.position as BufferAttribute;
    const arr = attr.array as Float32Array;
    flow.seeds.forEach((s, i) => {
      const e = Math.pow((t * s.speed + s.off) % 1, 1.6); // speeds up into the core
      const nx = nodePos[s.node * 3];
      const ny = nodePos[s.node * 3 + 1];
      const nz = nodePos[s.node * 3 + 2];
      const a = (1 - e) * (1 - e);
      const b = 2 * (1 - e) * e;
      arr[i * 3] = a * nx + b * nx * 0.5;
      arr[i * 3 + 1] = a * ny + b * (ny * 0.5 + s.lift);
      arr[i * 3 + 2] = a * nz + b * nz * 0.5;
    });
    attr.needsUpdate = true;
    const g = core.current;
    if (g) {
      g.rotation.set(t * 0.2, t * 0.35, 0);
      g.scale.setScalar(1 + Math.sin(t * 2.2) * 0.04);
    }
  });

  return (
    <Rig rotation={[0.15, 0, 0]} scale={0.95}>
      {rings.map((line, i) => (
        <primitive key={i} object={line} />
      ))}
      {nodes.map((_, i) => (
        <group
          key={i}
          ref={(g) => {
            nodeRefs.current[i] = g;
          }}
        >
          <mesh>
            <sphereGeometry args={[0.08, 16, 16]} />
            <meshBasicMaterial color={i % 4 === 0 ? CORAL : SKY_SOFT} toneMapped={false} />
          </mesh>
          <Glow size={0.7} color={i % 4 === 0 ? CORAL : SKY} opacity={0.8} />
        </group>
      ))}
      <GlowPoints geometry={flow.geometry} size={0.11} />
      <group ref={core}>
        <mesh>
          <icosahedronGeometry args={[0.78, 1]} />
          <meshBasicMaterial color={SKY_SOFT} wireframe transparent opacity={0.5} toneMapped={false} />
        </mesh>
        <mesh>
          <icosahedronGeometry args={[0.5, 3]} />
          <meshBasicMaterial color={INK} />
        </mesh>
      </group>
      <Glow size={3.4} color={SKY} opacity={0.45} />
      <Glow size={1.3} color={SKY_SOFT} opacity={0.9} />
    </Rig>
  );
}

/* ── AirviaGo Charter: block seats filling up inside the cabin ── */

const SEAT_X = [-0.96, -0.64, -0.32, 0.32, 0.64, 0.96];
const SEAT_ROWS = 12;
const ROW_GAP = 0.38;
const SEAT_BLOCKS = [
  { from: 0, to: 4, color: CORAL, start: 0 },
  { from: 4, to: 8, color: SKY, start: 1.3 },
  { from: 8, to: 12, color: SKY_SOFT, start: 2.6 },
];
const SEAT_CYCLE = 7.5;

/** Top view outline, nose toward -z. */
const CABIN: [number, number][] = [
  [0, -3.5], [0.62, -3.15], [1.2, -2.35], [1.28, 2.4], [0.95, 3.1], [0.36, 3.7], [-0.36, 3.7], [-0.95, 3.1], [-1.28, 2.4], [-1.2, -2.35], [-0.62, -3.15],
];
const WING: [number, number][] = [[1.26, -0.75], [3.3, 0.55], [3.3, 0.95], [1.28, 0.55]];
const FIN: [number, number][] = [[0.36, 3.3], [1.3, 3.95], [1.3, 4.15], [0.32, 3.75]];

function Charter() {
  const rowBlock = useMemo(() => Array.from({ length: SEAT_ROWS }, (_, r) => SEAT_BLOCKS.find((b) => r >= b.from && r < b.to)!), []);
  const seats = useMemo(() => {
    const m = new InstancedMesh(new BoxGeometry(0.24, 0.08, 0.27), new MeshBasicMaterial({ toneMapped: false }), SEAT_ROWS * SEAT_X.length);
    for (let i = 0; i < m.count; i++) m.setColorAt(i, MUTED);
    return m;
  }, []);
  // drawn as thin tubes: WebGL lines stay 1px wide and read too faint at this size
  const outline = useMemo(() => {
    const at = ([x, z]: [number, number]) => new Vector3(x, -0.05, z);
    const material = new MeshBasicMaterial({ color: SKY_SOFT, transparent: true, opacity: 0.95, toneMapped: false });
    const tube = (curve: Curve<Vector3>, segments: number, radius: number) => new Mesh(new TubeGeometry(curve, segments, radius, 6, false), material);
    const body = tube(new CatmullRomCurve3(CABIN.map(at), true, "centripetal"), 220, 0.035);
    const parts = [WING, FIN].flatMap((shape) =>
      [1, -1].map((side) => {
        const path = new CurvePath<Vector3>();
        const pts = shape.map(([x, z]) => at([x * side, z]));
        for (let i = 1; i < pts.length; i++) path.add(new LineCurve3(pts[i - 1], pts[i]));
        return tube(path, 64, 0.028);
      }),
    );
    return [body, ...parts];
  }, []);
  const tmp = useMemo(() => new Object3D(), []);
  const color = useMemo(() => new Color(), []);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    let i = 0;
    for (let r = 0; r < SEAT_ROWS; r++) {
      const block = rowBlock[r];
      const local = (((t - block.start) % SEAT_CYCLE) + SEAT_CYCLE) % SEAT_CYCLE;
      for (let c = 0; c < SEAT_X.length; c++) {
        const order = (r - block.from) * SEAT_X.length + c;
        const k = smooth((local - order * 0.07) / 0.35) * (1 - smooth((local - 6.2) / 0.8));
        tmp.position.set(SEAT_X[c], k * 0.1, (r - (SEAT_ROWS - 1) / 2) * ROW_GAP);
        tmp.scale.set(1, 1 + k * 1.6, 1);
        tmp.updateMatrix();
        seats.setMatrixAt(i, tmp.matrix);
        seats.setColorAt(i, color.copy(MUTED).lerp(block.color, k));
        i++;
      }
    }
    seats.instanceMatrix.needsUpdate = true;
    if (seats.instanceColor) seats.instanceColor.needsUpdate = true;
  });

  return (
    <Rig rotation={[0.95, 0.55, 0]} scale={0.66}>
      {outline.map((o, i) => (
        <primitive key={i} object={o} />
      ))}
      <primitive object={seats} />
      <Glow position={[0, 0.2, -1.5]} size={3.4} color={SKY} opacity={0.26} />
    </Rig>
  );
}

/* ── AirviaTech API: requests and responses travelling a layer stack ── */

const LEVELS = [-1.15, 0, 1.15];
const PIPES: [number, number][] = [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8], [0, 0]];
const PACKETS = 36;
const BARS = 7;

function Api() {
  const plates = useMemo(() => {
    const h = 1.3;
    const square = [new Vector3(-h, 0, -h), new Vector3(h, 0, -h), new Vector3(h, 0, h), new Vector3(-h, 0, h)];
    const grid: Vector3[] = [];
    for (let i = 1; i < 8; i++) {
      const v = -h + (i * 2 * h) / 8;
      grid.push(new Vector3(v, 0, -h), new Vector3(v, 0, h), new Vector3(-h, 0, v), new Vector3(h, 0, v));
    }
    return LEVELS.map((y, i) => {
      const edge = new LineLoop(lineGeometry(square), lineMaterial(i === 2 ? SKY_SOFT : "#9fb4e6", i === 2 ? 0.8 : 0.45));
      const lines = new LineSegments(lineGeometry(grid), lineMaterial("#9fb4e6", 0.08));
      edge.position.y = lines.position.y = y + 0.03;
      return [edge, lines];
    }).flat();
  }, []);
  const pipes = useMemo(
    () => new LineSegments(lineGeometry(PIPES.flatMap(([x, z]) => [new Vector3(x, LEVELS[0], z), new Vector3(x, LEVELS[2], z)])), lineMaterial("#9fb4e6", 0.22)),
    [],
  );
  const packets = useMemo(() => {
    const rnd = seeded(9);
    const seeds = Array.from({ length: PACKETS }, (_, i) => ({ pipe: i % PIPES.length, up: i % 2 === 0, off: rnd(), speed: 0.35 + rnd() * 0.3 }));
    return { seeds, geometry: glowPoints(PACKETS, (i) => (i % 2 === 0 ? SKY_SOFT : CORAL)) };
  }, []);
  const bars = useRef<(Mesh | null)[]>([]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const attr = packets.geometry.attributes.position as BufferAttribute;
    const arr = attr.array as Float32Array;
    const span = LEVELS[2] - LEVELS[0];
    packets.seeds.forEach((s, i) => {
      const f = (t * s.speed + s.off) % 1;
      const [x, z] = PIPES[s.pipe];
      arr[i * 3] = x;
      arr[i * 3 + 1] = s.up ? LEVELS[0] + f * span : LEVELS[2] - f * span;
      arr[i * 3 + 2] = z;
    });
    attr.needsUpdate = true;
    bars.current.forEach((m, i) => {
      if (!m) return;
      const h = 0.15 + Math.abs(Math.sin(t * 1.6 + i * 0.9)) * 0.7;
      m.scale.y = h;
      m.position.y = LEVELS[2] + 0.05 + h / 2;
    });
  });

  return (
    <Rig rotation={[0.5, 0.78, 0]} scale={0.95}>
      {LEVELS.map((y, i) => (
        <mesh key={y} position={[0, y, 0]}>
          <boxGeometry args={[2.6, 0.05, 2.6]} />
          <meshBasicMaterial color={i === 2 ? "#262c5a" : INK} transparent opacity={0.85} />
        </mesh>
      ))}
      {plates.map((o, i) => (
        <primitive key={i} object={o} />
      ))}
      <primitive object={pipes} />
      {LEVELS.flatMap((y) =>
        PIPES.map(([x, z]) => (
          <mesh key={`${x}${y}${z}`} position={[x, y + 0.06, z]}>
            <boxGeometry args={[0.1, 0.06, 0.1]} />
            <meshBasicMaterial color={SKY_SOFT} toneMapped={false} />
          </mesh>
        )),
      )}
      {Array.from({ length: BARS }, (_, i) => (
        <mesh
          key={i}
          ref={(m) => {
            bars.current[i] = m;
          }}
          position={[-0.9 + i * 0.3, LEVELS[2], -0.25]}
        >
          <boxGeometry args={[0.16, 1, 0.16]} />
          <meshBasicMaterial color={i % 3 === 1 ? CORAL : SKY} transparent opacity={0.85} toneMapped={false} />
        </mesh>
      ))}
      <GlowPoints geometry={packets.geometry} size={0.16} />
      <Glow position={[0, LEVELS[2] + 0.4, 0]} size={3} color={SKY} opacity={0.2} />
    </Rig>
  );
}

/* ── AirviaTech Agent: one hub, agencies around the world ── */

const GLOBE_R = 2;
const AGENTS = 80;
const AGENT_ARCS = 7;
const ARC_LIFE = 2.6;

function onSphere(lat: number, lon: number, r = GLOBE_R) {
  const la = (lat * Math.PI) / 180;
  const lo = (lon * Math.PI) / 180;
  return new Vector3(r * Math.cos(la) * Math.sin(lo), r * Math.sin(la), r * Math.cos(la) * Math.cos(lo));
}

function Agent() {
  const globe = useRef<Group>(null);
  const hub = useMemo(() => onSphere(41, 29), []);
  const graticule = useMemo(() => {
    const pts: Vector3[] = [];
    for (let lat = -60; lat <= 60; lat += 30)
      for (let i = 0; i < 72; i++) pts.push(onSphere(lat, i * 5), onSphere(lat, (i + 1) * 5));
    for (let lon = 0; lon < 360; lon += 30) for (let i = -18; i < 18; i++) pts.push(onSphere(i * 5, lon), onSphere((i + 1) * 5, lon));
    return new LineSegments(lineGeometry(pts), lineMaterial("#9fb4e6", 0.3));
  }, []);
  const agents = useMemo(() => {
    const rnd = seeded(21);
    const list = Array.from({ length: AGENTS }, () => onSphere(-45 + rnd() * 110, rnd() * 360, GLOBE_R * 1.005));
    const geometry = glowPoints(AGENTS, (i) => (i % 9 === 0 ? CORAL : SKY_SOFT));
    (geometry.attributes.position.array as Float32Array).set(list.flatMap((v) => [v.x, v.y, v.z]));
    return { list, geometry };
  }, []);
  const arcs = useMemo(() => Array.from({ length: AGENT_ARCS }, (_, i) => makeArc(i % 3 === 0 ? CORAL : SKY_SOFT)), []);
  const heads = useMemo(() => glowPoints(AGENT_ARCS, (i) => (i % 3 === 0 ? CORAL : SKY_SOFT)), []);
  const rnd = useMemo(() => seeded(3), []);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (globe.current) globe.current.rotation.y = -0.6 + t * 0.1;
    const head = heads.attributes.position.array as Float32Array;
    arcs.forEach((arc, i) => {
      if (t - arc.start > ARC_LIFE) {
        arc.start = t + i * 0.05;
        const b = agents.list[Math.floor(rnd() * AGENTS)];
        const mx = hub.x + b.x;
        const my = hub.y + b.y;
        const mz = hub.z + b.z;
        const len = Math.hypot(mx, my, mz) || 1;
        const lift = (GLOBE_R * (1.25 + hub.distanceTo(b) * 0.12)) / len;
        writeArc(arc, hub.x, hub.y, hub.z, b.x, b.y, b.z, mx * lift, my * lift, mz * lift);
      }
      const age = t - arc.start;
      const n = Math.round(smooth(age / 1.2) * ARC_STEPS);
      arc.line.geometry.setDrawRange(0, n + 1);
      (arc.line.material as LineBasicMaterial).opacity = 0.85 * (1 - smooth((age - 1.8) / 0.7));
      head.set(arc.positions.subarray(n * 3, n * 3 + 3), i * 3);
    });
    heads.attributes.position.needsUpdate = true;
  });

  return (
    <Rig rotation={[0.35, 0, 0.12]} scale={1.05}>
      <group ref={globe}>
        <mesh>
          <sphereGeometry args={[GLOBE_R * 0.985, 48, 48]} />
          <meshBasicMaterial color={INK} transparent opacity={0.55} depthWrite={false} />
        </mesh>
        <primitive object={graticule} />
        <GlowPoints geometry={agents.geometry} size={0.14} />
        {arcs.map((a, i) => (
          <primitive key={i} object={a.line} />
        ))}
        <GlowPoints geometry={heads} size={0.22} />
        <group position={hub}>
          <mesh>
            <sphereGeometry args={[0.07, 16, 16]} />
            <meshBasicMaterial color={CORAL} toneMapped={false} />
          </mesh>
          <Glow size={0.9} color={CORAL} />
        </group>
      </group>
      <Glow size={6.2} color={SKY} opacity={0.16} />
    </Rig>
  );
}

/* ── AirviaTech E-Commerce: a carousel of boarding passes ── */

const PASSES: [string, string, string, Color][] = [
  ["IST", "LHR", "AT 214", CORAL],
  ["AYT", "DXB", "AT 330", SKY],
  ["IST", "SIN", "AT 518", CORAL],
  ["SAW", "AMS", "AT 676", SKY],
  ["ESB", "CDG", "AT 452", CORAL],
];
const CAROUSEL_R = 2.1;

function passTexture(from: string, to: string, flight: string, accent: Color) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  const font = (w: number, px: number) => `${w} ${px}px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif`;
  ctx.fillStyle = "#f4f5fa";
  ctx.beginPath();
  ctx.roundRect(0, 0, 512, 256, 28);
  ctx.fill();
  ctx.fillStyle = `#${accent.getHexString()}`;
  ctx.fillRect(0, 0, 14, 256);
  ctx.fillStyle = "#8a90b8";
  ctx.font = font(700, 18);
  ctx.fillText("BOARDING PASS", 44, 50);
  ctx.fillText(flight, 44, 216);
  ctx.fillStyle = "#181c38";
  ctx.font = font(800, 72);
  ctx.fillText(from, 44, 140);
  ctx.fillText(to, 236, 140);
  ctx.strokeStyle = `#${accent.getHexString()}`;
  ctx.lineWidth = 3;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.moveTo(190, 116);
  ctx.lineTo(228, 116);
  ctx.stroke();
  ctx.setLineDash([5, 7]);
  ctx.strokeStyle = "#c3c8e0";
  ctx.beginPath();
  ctx.moveTo(392, 18);
  ctx.lineTo(392, 238);
  ctx.stroke();
  const rnd = seeded(from.charCodeAt(0) * 7 + to.charCodeAt(1));
  ctx.fillStyle = "#181c38";
  for (let x = 414; x < 488; ) {
    const w = 2 + Math.floor(rnd() * 5);
    ctx.fillRect(x, 60, w, 136);
    x += w + 2 + Math.floor(rnd() * 4);
  }
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function ECommerce() {
  const ring = useRef<Group>(null);
  const cards = useRef<(Group | null)[]>([]);
  const textures = useMemo(() => PASSES.map(([a, b, f, c]) => passTexture(a, b, f, c)), []);
  const floor = useMemo(() => {
    const pts = Array.from({ length: 129 }, (_, i) => new Vector3(Math.cos((i / 128) * TAU) * (CAROUSEL_R + 0.4), 0, Math.sin((i / 128) * TAU) * (CAROUSEL_R + 0.4)));
    const l = new Line(lineGeometry(pts), lineMaterial(SKY, 0.35));
    l.position.y = -1.05;
    return l;
  }, []);
  const sparks = useMemo(() => {
    const rnd = seeded(13);
    const seeds = Array.from({ length: 46 }, () => ({ a: rnd() * TAU, r: rnd() * (CAROUSEL_R + 0.3), off: rnd(), speed: 0.15 + rnd() * 0.2 }));
    return { seeds, geometry: glowPoints(46, (i) => (i % 3 === 0 ? CORAL : SKY_SOFT)) };
  }, []);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (ring.current) ring.current.rotation.y = t * 0.28;
    cards.current.forEach((g, i) => {
      if (g) g.position.y = Math.sin(t * 1.1 + i * 1.3) * 0.12;
    });
    const arr = sparks.geometry.attributes.position.array as Float32Array;
    sparks.seeds.forEach((s, i) => {
      const f = (t * s.speed + s.off) % 1;
      arr[i * 3] = Math.cos(s.a + t * 0.1) * s.r;
      arr[i * 3 + 1] = -1 + f * 2.8;
      arr[i * 3 + 2] = Math.sin(s.a + t * 0.1) * s.r;
    });
    sparks.geometry.attributes.position.needsUpdate = true;
  });

  return (
    <Rig rotation={[0.2, 0, 0]} scale={0.98}>
      <group ref={ring}>
        {textures.map((tex, i) => {
          const a = (i / PASSES.length) * TAU;
          return (
            <group
              key={i}
              ref={(g) => {
                cards.current[i] = g;
              }}
              position={[Math.sin(a) * CAROUSEL_R, 0, Math.cos(a) * CAROUSEL_R]}
              rotation={[0, a, 0]}
            >
              <mesh>
                <planeGeometry args={[2.1, 1.05]} />
                <meshBasicMaterial map={tex} transparent depthWrite={false} toneMapped={false} />
              </mesh>
              <mesh rotation={[0, Math.PI, 0]}>
                <planeGeometry args={[2.1, 1.05]} />
                <meshBasicMaterial color={SKY_SOFT} transparent opacity={0.14} depthWrite={false} />
              </mesh>
            </group>
          );
        })}
      </group>
      <primitive object={floor} />
      <GlowPoints geometry={sparks.geometry} size={0.1} />
      <Glow position={[0, -1, 0]} size={5} color={SKY} opacity={0.18} />
    </Rig>
  );
}

/* ── AirviaTech APP: the trip in your pocket ── */

function noteTexture() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#f4f5fa";
  ctx.beginPath();
  ctx.roundRect(0, 0, 256, 64, 18);
  ctx.fill();
  ctx.fillStyle = "#ff5a5f";
  ctx.beginPath();
  ctx.arc(32, 32, 13, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#181c38";
  ctx.fillRect(58, 20, 120, 9);
  ctx.fillStyle = "#b5bad6";
  ctx.fillRect(58, 37, 160, 7);
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

const ROUTE = new QuadraticBezierCurve3(new Vector3(-0.5, -0.75, 0), new Vector3(0.75, -0.1, 0), new Vector3(0.3, 1.0, 0));

function App() {
  const plane = useRef<Group>(null);
  const notes = useRef<(Mesh | null)[]>([]);
  const note = useMemo(() => noteTexture(), []);
  const route = useMemo(() => new Line(lineGeometry(ROUTE.getPoints(64)), lineMaterial(SKY_SOFT, 0.9)), []);
  const screenGrid = useMemo(() => {
    const pts: Vector3[] = [];
    for (let i = -3; i <= 3; i++) pts.push(new Vector3(i * 0.24, -1.1, 0), new Vector3(i * 0.24, 1.25, 0));
    for (let i = -4; i <= 5; i++) pts.push(new Vector3(-0.78, i * 0.24, 0), new Vector3(0.78, i * 0.24, 0));
    return new LineSegments(lineGeometry(pts), lineMaterial("#9fb4e6", 0.08));
  }, []);
  const at = useMemo(() => new Vector3(), []);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (plane.current) {
      ROUTE.getPoint(smooth((t * 0.22) % 1), at);
      plane.current.position.set(at.x, at.y, 0.02);
    }
    notes.current.forEach((m, i) => {
      if (!m) return;
      const f = (t * 0.22 + i / 3) % 1;
      m.position.set(1.05 + smooth(f * 3) * 0.55, -0.6 + f * 2, 0.45 + f * 0.25);
      (m.material as MeshBasicMaterial).opacity = smooth(f / 0.12) * (1 - smooth((f - 0.72) / 0.25));
    });
  });

  return (
    <Rig rotation={[0.08, -0.42, 0.04]} scale={0.95}>
      <Lights />
      <RoundedBox args={[1.9, 3.9, 0.18]} radius={0.24} smoothness={5}>
        <meshStandardMaterial color="#22274b" metalness={0.6} roughness={0.32} />
      </RoundedBox>
      <group position={[0, 0, 0.092]}>
        <mesh>
          <planeGeometry args={[1.7, 3.66]} />
          <meshBasicMaterial color="#141836" />
        </mesh>
        <group position={[0, 0, 0.004]}>
          <primitive object={screenGrid} />
          <primitive object={route} />
          <Glow position={[-0.5, -0.75, 0.01]} size={0.35} color={SKY} />
          <Glow position={[0.3, 1.0, 0.01]} size={0.45} color={CORAL} />
          <group ref={plane}>
            <Glow size={0.42} color={CORAL} />
            <mesh>
              <circleGeometry args={[0.045, 20]} />
              <meshBasicMaterial color="#ffffff" toneMapped={false} />
            </mesh>
          </group>
          <mesh position={[0, 1.62, 0]}>
            <planeGeometry args={[0.46, 0.09]} />
            <meshBasicMaterial color="#0d1028" />
          </mesh>
          {[
            [-1.36, 1.3],
            [-1.62, 0.9],
          ].map(([y, w]) => (
            <mesh key={y} position={[-0.65 + w / 2, y, 0]}>
              <planeGeometry args={[w, 0.16]} />
              <meshBasicMaterial color="#2a3060" />
            </mesh>
          ))}
        </group>
      </group>
      {[0, 1, 2].map((i) => (
        <mesh
          key={i}
          ref={(m) => {
            notes.current[i] = m;
          }}
        >
          <planeGeometry args={[1.3, 0.325]} />
          <meshBasicMaterial map={note} transparent opacity={0} side={DoubleSide} toneMapped={false} />
        </mesh>
      ))}
      <Glow position={[0, 0, -0.5]} size={5} color={SKY} opacity={0.15} />
    </Rig>
  );
}

/* ── AirviaTech Enterprise: company travel across the skyline ── */

const CITY = 7;
const CITY_GAP = 0.5;
const CITY_ARCS = 4;

function Enterprise() {
  const { towers, hubs } = useMemo(() => {
    const rnd = seeded(17);
    const n = CITY * CITY;
    const mesh = new InstancedMesh(new BoxGeometry(0.34, 1, 0.34), new MeshStandardMaterial({ roughness: 0.55, metalness: 0.25 }), n);
    const tmp = new Object3D();
    const color = new Color();
    const low = new Color("#323a74");
    const high = new Color("#7a84c6");
    const tops: Vector3[] = [];
    for (let i = 0; i < n; i++) {
      const gx = (i % CITY) - (CITY - 1) / 2;
      const gz = Math.floor(i / CITY) - (CITY - 1) / 2;
      const centre = 1 - Math.hypot(gx, gz) / 4.3;
      const h = 0.2 + rnd() * 0.6 + Math.max(0, centre) * 1.6 * rnd();
      tmp.position.set(gx * CITY_GAP, h / 2, gz * CITY_GAP);
      tmp.scale.set(1, h, 1);
      tmp.updateMatrix();
      mesh.setMatrixAt(i, tmp.matrix);
      mesh.setColorAt(i, color.copy(low).lerp(high, Math.min(1, h / 2)));
      tops.push(new Vector3(gx * CITY_GAP, h, gz * CITY_GAP));
    }
    // the six tallest towers are the company's offices
    const hubs = tops
      .slice()
      .sort((a, b) => b.y - a.y)
      .slice(0, 6);
    return { towers: mesh, hubs };
  }, []);
  const ground = useMemo(() => {
    const h = (CITY * CITY_GAP) / 2 + 0.3;
    const pts: Vector3[] = [];
    for (let i = 0; i <= 8; i++) {
      const v = -h + (i * 2 * h) / 8;
      pts.push(new Vector3(v, 0, -h), new Vector3(v, 0, h), new Vector3(-h, 0, v), new Vector3(h, 0, v));
    }
    return new LineSegments(lineGeometry(pts), lineMaterial("#9fb4e6", 0.12));
  }, []);
  const arcs = useMemo(() => Array.from({ length: CITY_ARCS }, (_, i) => makeArc(i % 2 === 0 ? CORAL : SKY_SOFT)), []);
  const heads = useMemo(() => glowPoints(CITY_ARCS, (i) => (i % 2 === 0 ? CORAL : SKY_SOFT)), []);
  const rings = useRef<(Mesh | null)[]>([]);
  const rnd = useMemo(() => seeded(8), []);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const head = heads.attributes.position.array as Float32Array;
    arcs.forEach((arc, i) => {
      if (t - arc.start > ARC_LIFE + 0.4) {
        arc.start = t + i * 0.6;
        arc.from = Math.floor(rnd() * hubs.length);
        arc.to = (arc.from + 1 + Math.floor(rnd() * (hubs.length - 1))) % hubs.length;
        const a = hubs[arc.from];
        const b = hubs[arc.to];
        writeArc(arc, a.x, a.y, a.z, b.x, b.y, b.z, (a.x + b.x) / 2, Math.max(a.y, b.y) + 1.2 + a.distanceTo(b) * 0.45, (a.z + b.z) / 2);
      }
      const age = t - arc.start;
      const n = Math.max(0, Math.round(smooth(age / 1.3) * ARC_STEPS));
      arc.line.geometry.setDrawRange(0, age < 0 ? 0 : n + 1);
      (arc.line.material as LineBasicMaterial).opacity = age < 0 ? 0 : 0.9 * (1 - smooth((age - 2) / 0.8));
      head.set(arc.positions.subarray(n * 3, n * 3 + 3), i * 3);
      // approval ping when the trip lands
      const ring = rings.current[i];
      if (ring) {
        const k = (age - 1.3) / 1.1;
        const b = hubs[arc.to];
        ring.position.set(b.x, b.y + 0.02, b.z);
        ring.scale.setScalar(1 + smooth(k) * 3);
        (ring.material as MeshBasicMaterial).opacity = k < 0 || k > 1 ? 0 : 0.9 * (1 - k);
      }
    });
    heads.attributes.position.needsUpdate = true;
  });

  return (
    <Rig rotation={[0.55, 0.78, 0]} scale={0.95}>
      <group position={[0, -0.75, 0]}>
        <Lights />
        <primitive object={ground} />
        <primitive object={towers} />
        {hubs.map((v, i) => (
          <group key={i} position={[v.x, v.y + 0.01, v.z]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[0.34, 0.34]} />
              <meshBasicMaterial color={SKY_SOFT} toneMapped={false} />
            </mesh>
            <Glow size={0.8} color={SKY} opacity={0.7} />
          </group>
        ))}
        {arcs.map((a, i) => (
          <primitive key={i} object={a.line} />
        ))}
        {arcs.map((_, i) => (
          <mesh
            key={i}
            rotation={[-Math.PI / 2, 0, 0]}
            ref={(m) => {
              rings.current[i] = m;
            }}
          >
            <ringGeometry args={[0.1, 0.14, 40]} />
            <meshBasicMaterial color={i % 2 === 0 ? CORAL : SKY_SOFT} transparent opacity={0} side={DoubleSide} toneMapped={false} />
          </mesh>
        ))}
        <GlowPoints geometry={heads} size={0.24} />
      </group>
    </Rig>
  );
}

/* ── Entry ───────────────────────────────────────────────── */

const SCENES: Record<string, () => ReactNode> = {
  "airviatech-aggregator": Aggregator,
  "airviago-charter": Charter,
  "airviatech-api": Api,
  "airviatech-agent": Agent,
  "airviatech-e-commerce": ECommerce,
  "airviatech-app": App,
  "airviatech-enterprise": Enterprise,
};

/** The hero scene for a product; products without their own scene get the aggregator core. */
export function ProductScene({ slug, className }: { slug: string; className?: string }) {
  const Scene = SCENES[slug] ?? Aggregator;
  return (
    <SceneCanvas className={className} camera={{ position: [0, 0, 10], fov: 35 }}>
      <Scene />
    </SceneCanvas>
  );
}
