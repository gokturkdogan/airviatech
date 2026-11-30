"use client";

import { useFrame } from "@react-three/fiber";
import { Suspense, useMemo, useRef } from "react";
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  type Group,
  type Material,
  type Mesh,
  type Object3D,
  RepeatWrapping,
  type SpotLight,
  type Sprite,
  type SpriteMaterial,
  SRGBColorSpace,
} from "three";
import { AvtJet } from "./AvtJet";
import SceneCanvas from "./SceneCanvas";

/*
 * Dusk take-off at "runway 35R": the AirviaTech 737 MAX rolls, rotates,
 * lifts off and retracts its gear. Runway markings, edge / taxiway / PAPI
 * lights, distant city lights and the Istanbul skyline are all procedural.
 * Units: 1 ≈ 6.3 m (the jet is ~6 units long). Runway runs along +X.
 */

const CYCLE = 12; // seconds per take-off
const GROUND_Y = 0.83; // jet origin height with wheels on the runway

function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/* ── Procedural textures ─────────────────────────────────── */

function glowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, "rgba(255,255,255,1)");
  grd.addColorStop(0.18, "rgba(255,255,255,0.85)");
  grd.addColorStop(0.45, "rgba(255,255,255,0.18)");
  grd.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** One 40-unit tile of runway: asphalt grain, edge stripes, centreline dashes. */
function runwayTexture() {
  const W = 1024;
  const H = 180;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  g.fillStyle = "#2a2d38";
  g.fillRect(0, 0, W, H);
  const rnd = seeded(5);
  for (let i = 0; i < 9000; i++) {
    const v = 30 + Math.floor(rnd() * 30);
    g.fillStyle = `rgba(${v},${v + 2},${v + 8},${0.35 + rnd() * 0.3})`;
    g.fillRect(rnd() * W, rnd() * H, 2, 2);
  }
  // tyre marks
  g.fillStyle = "rgba(10,10,14,0.35)";
  g.fillRect(0, H * 0.38, W, 6);
  g.fillRect(0, H * 0.58, W, 6);
  // edge stripes
  g.fillStyle = "rgba(235,235,230,0.85)";
  g.fillRect(0, 6, W, 5);
  g.fillRect(0, H - 11, W, 5);
  // centreline: two dashes per tile
  g.fillStyle = "rgba(240,240,235,0.9)";
  for (let k = 0; k < 2; k++) g.fillRect(k * (W / 2) + 40, H / 2 - 3, W / 2 - 200, 6);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/** Istanbul at dusk: domes, minarets, Galata tower, lit windows. */
function skylineTexture() {
  const W = 2048;
  const H = 256;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  const rnd = seeded(11);
  const base = H - 6;
  g.fillStyle = "#151938";
  // low city fabric
  for (let x = 0; x < W; ) {
    const w = 18 + rnd() * 50;
    const h = 14 + rnd() * 46;
    g.fillRect(x, base - h, w, h + 6);
    x += w - 2;
  }
  const mosque = (cx: number, r: number) => {
    g.beginPath();
    g.arc(cx, base - r * 0.6, r, Math.PI, 0);
    g.fill();
    g.fillRect(cx - r * 1.4, base - r * 0.65, r * 2.8, r * 0.65 + 6);
    [-1.6, -1.25, 1.25, 1.6].forEach((o, i) => {
      const mx = cx + o * r;
      const mh = r * (i % 3 === 0 ? 2.7 : 2.3);
      g.fillRect(mx - 3, base - mh, 6, mh);
      g.beginPath();
      g.moveTo(mx - 4, base - mh);
      g.lineTo(mx, base - mh - 16);
      g.lineTo(mx + 4, base - mh);
      g.fill();
    });
  };
  mosque(420, 58);
  mosque(1460, 46);
  mosque(1900, 30);
  // Galata tower
  g.fillRect(980, base - 150, 34, 150);
  g.beginPath();
  g.moveTo(974, base - 150);
  g.lineTo(997, base - 196);
  g.lineTo(1020, base - 150);
  g.fill();
  // lit windows
  for (let i = 0; i < 520; i++) {
    const x = rnd() * W;
    const y = base - 4 - rnd() * 40;
    g.fillStyle = rnd() > 0.5 ? "rgba(255,210,150,0.75)" : "rgba(255,236,200,0.5)";
    g.fillRect(x, y, 2, 2);
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/* ── Airport ─────────────────────────────────────────────── */

function pointsGeometry(pts: number[]) {
  const geo = new BufferGeometry();
  geo.setAttribute("position", new BufferAttribute(new Float32Array(pts), 3));
  return geo;
}

function Airport() {
  const glow = useMemo(() => glowTexture(), []);
  const runway = useMemo(() => {
    const t = runwayTexture();
    t.repeat.set(6, 1);
    return t;
  }, []);
  const skyline = useMemo(() => {
    const t = skylineTexture();
    t.wrapS = RepeatWrapping;
    t.repeat.set(5, 1);
    return t;
  }, []);

  const { edge, taxi, city } = useMemo(() => {
    const edgePts: number[] = [];
    for (let x = -120; x <= 120; x += 3) edgePts.push(x, 0.08, 3.75, x, 0.08, -3.75);
    const taxiPts: number[] = [];
    for (let x = -120; x <= 120; x += 4) taxiPts.push(x, 0.06, -12.5, x + 2, 0.06, -15.5);
    const rnd = seeded(3);
    const cityPts: number[] = [];
    for (let i = 0; i < 420; i++) cityPts.push(-240 + rnd() * 480, 0.05, -90 - rnd() * 100);
    return { edge: pointsGeometry(edgePts), taxi: pointsGeometry(taxiPts), city: pointsGeometry(cityPts) };
  }, []);

  // PAPI bar: two white, two red as seen from an aircraft on glide path
  const papi = [0, 1, 2, 3].map((i) => ({ z: -5.4 - i * 0.9, color: i < 2 ? "#ffffff" : "#ff3b3b" }));

  return (
    <group>
      {/* ground */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -40]}>
        <planeGeometry args={[600, 300]} />
        <meshStandardMaterial color="#0b1024" roughness={1} />
      </mesh>
      {/* runway + parallel taxiway */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
        <planeGeometry args={[240, 7.2]} />
        <meshStandardMaterial map={runway} roughness={0.85} metalness={0.05} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.008, -14]}>
        <planeGeometry args={[240, 3]} />
        <meshStandardMaterial color="#1a1d29" roughness={0.9} />
      </mesh>

      {/* lights */}
      <points geometry={edge}>
        <pointsMaterial map={glow} color="#ffd9a0" size={0.9} sizeAttenuation transparent depthWrite={false} blending={AdditiveBlending} />
      </points>
      <points geometry={taxi}>
        <pointsMaterial map={glow} color="#4f8dff" size={0.7} sizeAttenuation transparent depthWrite={false} blending={AdditiveBlending} />
      </points>
      <points geometry={city}>
        <pointsMaterial map={glow} color="#ffc48a" size={0.9} sizeAttenuation transparent opacity={0.55} depthWrite={false} blending={AdditiveBlending} />
      </points>
      {papi.map((p) => (
        <sprite key={p.z} position={[-30, 0.15, p.z - 1]} scale={[0.45, 0.45, 1]}>
          <spriteMaterial map={glow} color={p.color} transparent depthWrite={false} blending={AdditiveBlending} />
        </sprite>
      ))}

      {/* Istanbul on the horizon */}
      <mesh position={[0, 6.5, -190]}>
        <planeGeometry args={[700, 13.5]} />
        <meshBasicMaterial map={skyline} transparent fog={false} opacity={0.9} />
      </mesh>
    </group>
  );
}

/* ── The jet: roll, rotate, lift off, gear up ────────────── */

const ROLL = 6; // seconds of ground roll before rotation

/** Jet position along the take-off at time t (seconds into the cycle). */
function jetPose(t: number) {
  const vRot = (2 * 38) / ROLL; // speed reached at rotation (quadratic ease)
  const x = t < ROLL ? -38 + 38 * (t / ROLL) * (t / ROLL) : vRot * (t - ROLL) + 0.6 * (t - ROLL) * (t - ROLL);
  const air = Math.max(0, t - (ROLL + 0.8));
  const y = GROUND_Y + air * air * 0.55 + air * 0.6;
  return { x, y };
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function TakeoffJet() {
  const jet = useRef<Group>(null);
  const gear = useRef<Object3D[] | null>(null);
  const spot = useRef<SpotLight>(null);
  const spotTarget = useRef<Object3D>(null);
  const strobes = useRef<(Sprite | null)[]>([]);
  const beacon = useRef<Sprite>(null);
  const glow = useMemo(() => glowTexture(), []);

  useFrame((state) => {
    const g = jet.current;
    if (!g) return;
    if (spot.current && spotTarget.current && spot.current.target !== spotTarget.current) {
      spot.current.target = spotTarget.current;
    }
    if (!gear.current) {
      const found: Object3D[] = [];
      g.traverse((o) => {
        const m = o as Mesh;
        if (!m.isMesh) return;
        const mats = (Array.isArray(m.material) ? m.material : [m.material]) as Material[];
        if (mats.some((mt) => /^(Roda|Landing Gear)$/.test(mt.name))) found.push(m);
      });
      if (found.length) gear.current = found;
    }

    const t = state.clock.elapsedTime % CYCLE;
    // ground roll: accelerate from x=-46 to the rotation point at x=0 in 7 s
    const { x, y } = jetPose(t);
    const pitch = smooth(ROLL - 0.2, ROLL + 1.0, t) * 0.2 - smooth(ROLL + 6, ROLL + 9, t) * 0.06;

    g.position.set(x, y, 0);
    g.rotation.set(0, 0, pitch);

    const gearDown = t < ROLL + 2.4;
    gear.current?.forEach((m) => (m.visible = gearDown));

    // aircraft lights
    if (spot.current) spot.current.intensity = t < ROLL + 3 ? 60 : 30;
    const strobeOn = (t * 1.1) % 1 < 0.06;
    strobes.current.forEach((s) => {
      if (s) (s.material as SpriteMaterial).opacity = strobeOn ? 1 : 0;
    });
    if (beacon.current) (beacon.current.material as SpriteMaterial).opacity = (t * 0.9) % 1 < 0.25 ? 1 : 0.1;
  });

  return (
    <group ref={jet} position={[-38, GROUND_Y, 0]}>
      <AvtJet gear />
      {/* landing light lighting up the runway ahead */}
      <spotLight ref={spot} position={[1.6, -0.3, 0]} angle={0.32} penumbra={0.7} distance={45} decay={1.2} color="#fff4e0" />
      <object3D ref={spotTarget} position={[14, -1.4, 0]} />
      <sprite position={[1.3, -0.25, 0.55]} scale={[0.9, 0.9, 1]}>
        <spriteMaterial map={glow} color="#fff4e0" transparent depthWrite={false} blending={AdditiveBlending} />
      </sprite>
      {/* nav lights: red to port (-z), green to starboard (+z) */}
      <sprite position={[-0.7, 0.15, -2.78]} scale={[0.6, 0.6, 1]}>
        <spriteMaterial map={glow} color="#ff2a2a" transparent depthWrite={false} blending={AdditiveBlending} />
      </sprite>
      <sprite position={[-0.7, 0.15, 2.78]} scale={[0.6, 0.6, 1]}>
        <spriteMaterial map={glow} color="#2aff7a" transparent depthWrite={false} blending={AdditiveBlending} />
      </sprite>
      {[-2.8, 2.8].map((z, i) => (
        <sprite
          key={z}
          ref={(s) => {
            strobes.current[i] = s;
          }}
          position={[-0.75, 0.15, z]}
          scale={[1.6, 1.6, 1]}
        >
          <spriteMaterial map={glow} color="#ffffff" transparent opacity={0} depthWrite={false} blending={AdditiveBlending} />
        </sprite>
      ))}
      <sprite ref={beacon} position={[0, 0.55, 0]} scale={[0.7, 0.7, 1]}>
        <spriteMaterial map={glow} color="#ff3030" transparent depthWrite={false} blending={AdditiveBlending} />
      </sprite>
    </group>
  );
}

/* ── Camera: runway-side, gently tracking the jet ───────── */

function CameraRig() {
  const look = useRef({ x: -6 });
  useFrame((state) => {
    const t = state.clock.elapsedTime % CYCLE;
    const cam = state.camera;

    // Phones: the frame is narrow, so the camera stays with the jet for the whole
    // take-off (a little lead room ahead of the nose) and cuts back at the loop.
    if (state.size.width < 768) {
      const { x, y } = jetPose(t);
      const lx = x + 2.2;
      const ly = 1.2 + (y - GROUND_Y) * 0.85;
      cam.position.set(lx + 3, 1.5 + (y - GROUND_Y) * 0.55, 22);
      cam.lookAt(lx, ly, 0);
      return;
    }

    // Desktop: runway-side camera that gently pans with the roll and tilts up on the climb
    const jetX = t < ROLL ? -38 + 38 * (t / ROLL) ** 2 : 12.7 * (t - ROLL);
    const targetX = Math.max(-12, Math.min(14, jetX * 0.6));
    look.current.x += (targetX - look.current.x) * 0.05;
    cam.position.set(3 + look.current.x * 0.2, 1.4, 15);
    cam.lookAt(look.current.x, 1.9 + Math.max(0, t - ROLL - 0.5) * 0.45, 0);
  });
  return null;
}

export default function Takeoff({ className }: { className?: string }) {
  return (
    <SceneCanvas className={className} camera={{ position: [3, 1.4, 15], fov: 32 }}>
      <fog attach="fog" args={["#2b2a55", 40, 230]} />
      <hemisphereLight args={["#a9b8ff", "#141838", 0.9]} />
      <directionalLight position={[-30, 12, -40]} intensity={1.6} color="#ffb48a" />
      <directionalLight position={[20, 25, 30]} intensity={0.7} color="#cfe0ff" />
      <CameraRig />
      <Airport />
      <Suspense fallback={null}>
        <TakeoffJet />
      </Suspense>
    </SceneCanvas>
  );
}
