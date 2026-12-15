"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  type Group,
  type LineSegments,
  type Mesh,
  type MeshBasicMaterial,
  type Points,
  type PointsMaterial,
  Quaternion,
  ShaderMaterial,
  TorusGeometry,
  Vector3,
} from "three";
import { prefersReducedMotion } from "@/components/motion/useInView";
import { Airliner } from "./Airliner";
import { AvtJet } from "./AvtJet";
import { makeDotTexture } from "./Career";
import { fibonacciSphere, latLonToVec3 } from "./geo";
import SceneCanvas from "./SceneCanvas";
import { Contrails, Lights } from "./Sky";

export type OrbitCategory = { id: string; label: string; items: string[]; color: string };

const TAU = Math.PI * 2;
const D2R = Math.PI / 180;
const VIEW_H = 2 * 14 * Math.tan((32 / 2) * (Math.PI / 180));
const R = 2.3; // globe radius
const RING = R * 1.62; // the AirviaTech platform ring
const HQ = { lat: 41.01, lon: 28.98 }; // Istanbul
const FACE_YAW = -Math.PI / 2 - HQ.lon * D2R; // turns Istanbul toward the camera
const FACE_TILT = 0.5;
const TRAIL = 14; // segments per supply stream
const GAP = 0.05; // rad between category arcs
const DUST = 420;

const hash = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const easeOut = (x: number) => 1 - Math.pow(1 - clamp01(x), 3);
const easeOutBack = (x: number) => {
  const y = clamp01(x) - 1;
  return 1 + 2.4 * y * y * y + 1.4 * y * y;
};
/** 0 at the top of the page, 1 once the first screen has scrolled away. */
const climb = () => Math.min(1, window.scrollY / Math.max(1, window.innerHeight));
const merc = (lat: number) => (180 / Math.PI) * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));

/* ── Land: the flight map's coastlines (Europe, Middle East, North Africa) as dots on the globe ── */

type MapData = { k: number; origin: [number, number]; land: { hole: boolean; pts: number[] }[] };

const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Land dots on the globe, with a brightness that fades out toward the edges of the map data. */
function landOnGlobe(data: MapData): { pos: Float32Array; col: Float32Array } {
  const [lon0, lat0] = data.origin;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const ring of data.land)
    for (let i = 0; i < ring.pts.length; i += 2) {
      x0 = Math.min(x0, ring.pts[i]);
      x1 = Math.max(x1, ring.pts[i]);
      y0 = Math.min(y0, ring.pts[i + 1]);
      y1 = Math.max(y1, ring.pts[i + 1]);
    }
  const px = 40;
  const cv = document.createElement("canvas");
  cv.width = Math.ceil((x1 - x0) * px);
  cv.height = Math.ceil((y1 - y0) * px);
  const ctx = cv.getContext("2d", { willReadFrequently: true })!;
  ctx.beginPath();
  for (const ring of data.land) {
    for (let i = 0; i < ring.pts.length; i += 2) {
      const X = (ring.pts[i] - x0) * px;
      const Y = (ring.pts[i + 1] - y0) * px;
      if (i === 0) ctx.moveTo(X, Y);
      else ctx.lineTo(X, Y);
    }
    ctx.closePath();
  }
  ctx.fillStyle = "#fff";
  ctx.fill("evenodd");
  const img = ctx.getImageData(0, 0, cv.width, cv.height).data;
  const out: number[] = [];
  const col: number[] = [];
  const tint = new Color("#9fd6e8");
  const lonA = lon0 + x0 / data.k;
  const lonB = lon0 + x1 / data.k;
  const m0 = merc(lat0);
  for (let lat = -10; lat <= 72; lat += 0.85) {
    const step = 0.85 / Math.max(0.2, Math.cos(lat * D2R));
    for (let lon = -30; lon <= 80; lon += step) {
      const x = (lon - lon0) * data.k;
      const y = -(merc(lat) - m0) * data.k; // map units, north negative
      if (x < x0 || x >= x1 || y < y0 || y >= y1) continue;
      const X = Math.floor((x - x0) * px);
      const Y = Math.floor((y - y0) * px);
      if (img[(Y * cv.width + X) * 4 + 3] > 128) {
        const v = latLonToVec3(lat, lon, R * 1.004);
        out.push(v.x, v.y, v.z);
        // the data covers Europe, the Middle East and North Africa: let it melt into the globe at its edges
        const latS = -(y1 / data.k);
        const fade =
          smooth(0, 1, (merc(lat) - m0 - latS) / 9) *
          smooth(0, 1, (-(y0 / data.k) - (merc(lat) - m0)) / 9) *
          smooth(0, 1, (lon - lonA) / 10) *
          smooth(0, 1, (lonB - lon) / 10);
        col.push(tint.r * fade, tint.g * fade, tint.b * fade);
      }
    }
  }
  return { pos: new Float32Array(out), col: new Float32Array(col) };
}

function useLand() {
  const [land, setLand] = useState<{ pos: Float32Array; col: Float32Array } | null>(null);
  useEffect(() => {
    let alive = true;
    fetch("/data/flightmap.json")
      .then((r) => r.json())
      .then((d: MapData) => alive && setLand(landOnGlobe(d)))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  return land;
}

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

/** Soft atmosphere: brightest at the globe's rim. */
function atmosphere(color: string) {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { color: { value: new Color(color) }, strength: { value: 0 } },
    vertexShader: `varying vec3 vN; varying vec3 vV;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform vec3 color; uniform float strength; varying vec3 vN; varying vec3 vV;
      void main() {
        float f = pow(1.0 - abs(dot(vN, vV)), 4.0) * strength;
        gl_FragColor = vec4(color * f, f);
      }`,
  });
}

/* ── Scene ───────────────────────────────────────────── */

function Ecosystem({ categories, labels }: { categories: OrbitCategory[]; labels: RefObject<(HTMLDivElement | null)[]> }) {
  const { size, camera } = useThree();
  const pointer = usePointer();
  const reduced = useMemo(() => prefersReducedMotion(), []);
  const tex = useMemo(() => makeDotTexture(), []);
  const land = useLand();

  const root = useRef<Group>(null);
  const globe = useRef<Group>(null);
  const ringTilt = useRef<Group>(null);
  const ringSpin = useRef<Group>(null);
  const oceanMat = useRef<PointsMaterial>(null);
  const landMat = useRef<PointsMaterial>(null);
  const beacon = useRef<Mesh>(null);
  const streams = useRef<LineSegments>(null);
  const ticks = useRef<Points>(null);
  const jet = useRef<Group>(null);
  const dust = useRef<Points>(null);
  const air = useMemo(() => atmosphere("#67bad5"), []);
  useEffect(() => () => air.dispose(), [air]);

  // the platform ring: one arc per category, its length set by how many suppliers it holds
  const total = categories.reduce((a, c) => a + c.items.length, 0);
  const arcs = useMemo(() => {
    const free = TAU - GAP * categories.length;
    let a = 0;
    return categories.map((c) => {
      const len = (free * c.items.length) / Math.max(1, total);
      const arc = { ...c, start: a, len, colour: new Color(c.color), geo: new TorusGeometry(RING, 0.018, 6, Math.max(12, Math.round(len * 40)), len) };
      a += len + GAP;
      return arc;
    });
  }, [categories, total]);
  useEffect(() => () => arcs.forEach((a) => a.geo.dispose()), [arcs]);

  // every supplier: a source on the globe and a tick on its category's arc
  const suppliers = useMemo(() => {
    const dirs = fibonacciSphere(total, 1);
    const list: { src: Vector3; tick: Vector3; colour: Color; period: number; phase: number }[] = [];
    let i = 0;
    arcs.forEach((arc) => {
      arc.items.forEach((_, j) => {
        const a = arc.start + ((j + 0.5) / arc.items.length) * arc.len;
        list.push({
          src: dirs[(i * 29) % total].clone().multiplyScalar(R * 1.01), // scattered, so colours mix over the globe
          tick: new Vector3(Math.cos(a) * RING, Math.sin(a) * RING, 0),
          colour: arc.colour,
          period: 2.4 + hash(i) * 2.2,
          phase: hash(i + 17) * 6,
        });
        i++;
      });
    });
    return list;
  }, [arcs, total]);

  const geos = useMemo(() => {
    const ocean = new BufferGeometry();
    const pts = fibonacciSphere(2400, R * 1.002);
    ocean.setAttribute("position", new BufferAttribute(new Float32Array(pts.flatMap((v) => [v.x, v.y, v.z])), 3));
    const stream = new BufferGeometry();
    stream.setAttribute("position", new BufferAttribute(new Float32Array(total * TRAIL * 6), 3));
    stream.setAttribute("color", new BufferAttribute(new Float32Array(total * TRAIL * 6), 3));
    const tick = new BufferGeometry();
    tick.setAttribute("position", new BufferAttribute(new Float32Array(total * 3), 3));
    tick.setAttribute("color", new BufferAttribute(new Float32Array(total * 3), 3));
    const d = new Float32Array(DUST * 3);
    for (let k = 0; k < DUST; k++) {
      const r = 6 + hash(k) * 10;
      const a = hash(k + 1) * TAU;
      const b = (hash(k + 2) - 0.5) * Math.PI;
      d.set([Math.cos(a) * Math.cos(b) * r, Math.sin(b) * r * 0.6, Math.sin(a) * Math.cos(b) * r - 6], k * 3);
    }
    const dustG = new BufferGeometry();
    dustG.setAttribute("position", new BufferAttribute(d, 3));
    return { ocean, stream, tick, dustG };
  }, [total]);
  const landGeo = useMemo(() => {
    if (!land) return null;
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(land.pos, 3));
    g.setAttribute("color", new BufferAttribute(land.col, 3));
    return g;
  }, [land]);
  useEffect(() => () => landGeo?.dispose(), [landGeo]);

  const hq = useMemo(() => {
    const p = latLonToVec3(HQ.lat, HQ.lon, R * 1.012);
    return { pos: p, facing: new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), p.clone().normalize()) };
  }, []);

  const desktop = size.width >= 1024;
  const viewW = (VIEW_H * size.width) / size.height;
  const layout = desktop
    ? { x: viewW * 0.29, y: -0.4, s: Math.min(0.95, viewW / 14) }
    : { x: 0, y: VIEW_H * (0.5 - 235 / size.height), s: Math.min(0.58, viewW / 9.6) };

  const scratch = useMemo(
    () => ({
      s: new Vector3(),
      e: new Vector3(),
      c: new Vector3(),
      p: new Vector3(),
      qg: new Quaternion(),
      qr: new Quaternion(),
      col: new Color(),
      centre: new Vector3(),
      edge: new Vector3(),
    }),
    [],
  );

  useFrame((state) => {
    const { s, e, c, p, qg, qr, col, centre, edge } = scratch;
    const t = reduced ? 7 : state.clock.elapsedTime;
    const up = climb();
    const enter = easeOut(t / 1.8);

    const r = root.current;
    if (r) {
      r.position.set(layout.x + pointer.current.x * 0.3, layout.y + up * 2.4 - pointer.current.y * 0.18, 0);
      r.scale.setScalar(layout.s * (0.9 + enter * 0.1));
    }
    const g = globe.current;
    if (g) {
      g.rotation.x = FACE_TILT + pointer.current.y * 0.12;
      g.rotation.y = FACE_YAW + Math.sin(t * 0.11) * 0.38 + pointer.current.x * 0.25;
    }
    if (oceanMat.current) oceanMat.current.opacity = 0.45 * enter;
    if (landMat.current) landMat.current.opacity = 0.95 * easeOut((t - 0.3) / 1.6);
    air.uniforms.strength.value = 0.9 * enter;

    // Istanbul: AirviaTech's beacon
    const b = beacon.current;
    if (b) {
      const u = (t * 0.55) % 1;
      b.scale.setScalar(1 + u * 3.2);
      (b.material as MeshBasicMaterial).opacity = 0.8 * (1 - u) * enter;
    }

    // the platform ring grows in, tilts as the page scrolls, and slowly turns
    const grow = Math.max(0.001, easeOutBack((t - 0.6) / 1.5));
    const rt = ringTilt.current;
    const rs = ringSpin.current;
    if (rt) {
      rt.rotation.set(1.28 + up * 0.25 + pointer.current.y * 0.06, 0, -0.34 + pointer.current.x * 0.05);
      rt.scale.setScalar(grow);
    }
    if (rs) rs.rotation.z = t * 0.045;
    if (jet.current) {
      const a = t * 0.3 + 2;
      jet.current.position.set(Math.cos(a) * RING * 1.07, Math.sin(a) * RING * 1.07, 0.06);
      jet.current.rotation.z = a + Math.PI / 2;
      jet.current.visible = t > 1.2;
    }

    // supply streams: comets from the globe up to their supplier's tick on the ring
    if (g && rt && rs) {
      qg.copy(g.quaternion);
      qr.copy(rt.quaternion).multiply(rs.quaternion);
      const sa = geos.stream.getAttribute("position") as BufferAttribute;
      const sc = geos.stream.getAttribute("color") as BufferAttribute;
      const ta = geos.tick.getAttribute("position") as BufferAttribute;
      const tc = geos.tick.getAttribute("color") as BufferAttribute;
      for (let i = 0; i < suppliers.length; i++) {
        const sp = suppliers[i];
        s.copy(sp.src).applyQuaternion(qg);
        e.copy(sp.tick).applyQuaternion(qr).multiplyScalar(grow);
        ta.setXYZ(i, e.x, e.y, e.z);
        // bend the stream outward through a point above the globe
        c.copy(s).add(e).multiplyScalar(0.5).normalize().multiplyScalar(R * 1.95);
        const head = t < 1.8 ? -1 : ((t - 1.8 + sp.phase) % sp.period) / 1.5; // 1.5 s to climb, then rest
        const front = s.z > R * 0.15; // only from the side facing us
        const hit = head > 1 && head < 1.5 ? 1 - (head - 1) / 0.5 : 0;
        const base = (0.45 + hit * 1.6) * Math.min(1, grow);
        col.copy(sp.colour);
        tc.setXYZ(i, col.r * base, col.g * base, col.b * base);
        for (let k = 0; k < TRAIL; k++) {
          const v0 = head - 0.42 * (1 - k / TRAIL);
          const v1 = head - 0.42 * (1 - (k + 1) / TRAIL);
          const idx = (i * TRAIL + k) * 2;
          if (!front || head < 0 || v1 <= 0 || v0 >= 1) {
            sa.setXYZ(idx, 0, 0, 0);
            sa.setXYZ(idx + 1, 0, 0, 0);
            sc.setXYZ(idx, 0, 0, 0);
            sc.setXYZ(idx + 1, 0, 0, 0);
            continue;
          }
          for (let q = 0; q < 2; q++) {
            const u = clamp01(q ? v1 : v0);
            const m = 1 - u;
            // quadratic Bézier s → c → e
            p.set(
              m * m * s.x + 2 * m * u * c.x + u * u * e.x,
              m * m * s.y + 2 * m * u * c.y + u * u * e.y,
              m * m * s.z + 2 * m * u * c.z + u * u * e.z,
            );
            sa.setXYZ(idx + q, p.x, p.y, p.z);
            const fade = ((k + q) / TRAIL) * 2.4;
            sc.setXYZ(idx + q, col.r * fade, col.g * fade, col.b * fade);
          }
        }
      }
      sa.needsUpdate = true;
      sc.needsUpdate = true;
      ta.needsUpdate = true;
      tc.needsUpdate = true;
    }
    if (dust.current) dust.current.rotation.y = t * 0.008;

    // category tags ride the middle of their arcs; dimmed while the globe hides them
    const tags = labels.current;
    if (tags && r && rt && rs) {
      r.updateWorldMatrix(true, false);
      centre.set(0, 0, 0).applyMatrix4(r.matrixWorld);
      edge.set(R, 0, 0).applyMatrix4(r.matrixWorld);
      const cz = centre.z;
      centre.project(camera);
      edge.project(camera);
      const globePx = Math.abs(edge.x - centre.x) * size.width * 0.5;
      const gx = ((centre.x + 1) / 2) * size.width;
      const gy = ((1 - centre.y) / 2) * size.height;
      for (let i = 0; i < arcs.length; i++) {
        const el = tags[i];
        if (!el) continue;
        const a = arcs[i].start + arcs[i].len / 2;
        p.set(Math.cos(a) * RING * 1.13, Math.sin(a) * RING * 1.13, 0).applyQuaternion(qr).multiplyScalar(grow);
        p.applyMatrix4(r.matrixWorld);
        const behind = p.z < cz;
        p.project(camera);
        const x = ((p.x + 1) / 2) * size.width;
        const y = ((1 - p.y) / 2) * size.height;
        const hidden = behind && Math.hypot(x - gx, y - gy) < globePx;
        const show = t > 2 && y > 100 && y < size.height - 20 && x > 10 && x < size.width - 10;
        el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
        el.style.opacity = show ? (hidden ? "0.18" : behind ? "0.6" : "1") : "0";
      }
    }
  });

  return (
    <>
      <points ref={dust} geometry={geos.dustG}>
        <pointsMaterial map={tex} size={0.06} color="#9fd6e8" transparent opacity={0.45} depthWrite={false} blending={AdditiveBlending} />
      </points>
      <group ref={root} position={[layout.x, layout.y, 0]} scale={layout.s}>
        <group ref={globe} rotation={[FACE_TILT, FACE_YAW, 0]}>
          {/* solid core hides what passes behind the globe */}
          <mesh>
            <sphereGeometry args={[R * 0.99, 64, 64]} />
            <meshBasicMaterial color="#141a3e" />
          </mesh>
          <points geometry={geos.ocean}>
            <pointsMaterial ref={oceanMat} map={tex} size={0.05} color="#7f93cc" transparent opacity={0} depthWrite={false} />
          </points>
          {landGeo && (
            <points geometry={landGeo}>
              <pointsMaterial ref={landMat} map={tex} size={0.075} vertexColors transparent opacity={0} depthWrite={false} blending={AdditiveBlending} />
            </points>
          )}
          <mesh position={hq.pos} quaternion={hq.facing}>
            <circleGeometry args={[0.045, 24]} />
            <meshBasicMaterial color="#ff5a5f" toneMapped={false} />
          </mesh>
          <mesh ref={beacon} position={hq.pos} quaternion={hq.facing}>
            <ringGeometry args={[0.07, 0.09, 40]} />
            <meshBasicMaterial color="#ff5a5f" transparent side={DoubleSide} depthWrite={false} />
          </mesh>
        </group>
        <mesh scale={1.08} material={air}>
          <sphereGeometry args={[R, 64, 64]} />
        </mesh>

        {/* AirviaTech platform ring */}
        <group ref={ringTilt}>
          <group ref={ringSpin}>
            {arcs.map((a) => (
              <group key={a.id} rotation={[0, 0, a.start]}>
                <mesh geometry={a.geo}>
                  <meshBasicMaterial color={a.colour} toneMapped={false} />
                </mesh>
                <mesh geometry={a.geo} scale={[1, 1, 3]}>
                  <meshBasicMaterial color={a.colour} transparent opacity={0.18} blending={AdditiveBlending} depthWrite={false} />
                </mesh>
              </group>
            ))}
          </group>
          <group ref={jet} visible={false}>
            {/* the ring tilt turns its local +Z downward, so the jet's up is -Z */}
            <group rotation={[-Math.PI / 2, 0, 0]} scale={0.2}>
              <Suspense fallback={<Airliner />}>
                <AvtJet />
                <Contrails x={-4} y={-0.27} z={0.74} />
              </Suspense>
            </group>
          </group>
        </group>

        <lineSegments ref={streams} geometry={geos.stream}>
          <lineBasicMaterial vertexColors transparent blending={AdditiveBlending} depthWrite={false} />
        </lineSegments>
        <points ref={ticks} geometry={geos.tick}>
          <pointsMaterial map={tex} size={0.2} vertexColors transparent depthWrite={false} blending={AdditiveBlending} />
        </points>
      </group>
    </>
  );
}

/**
 * Suppliers hero: a dotted globe, Istanbul's beacon turned toward us, ringed
 * by the AirviaTech platform. Each category is an arc of the ring sized by its
 * suppliers; supply streams rise from around the world into each supplier's
 * place on the ring while the AirviaTech jet laps it.
 */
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
          <span className="size-1.5 rounded-full" style={{ background: c.color, boxShadow: `0 0 8px ${c.color}` }} />
          <span className="font-display text-[12px] font-semibold tracking-wide text-white">{c.label}</span>
        </div>
      ))}
    </div>
  );
}
