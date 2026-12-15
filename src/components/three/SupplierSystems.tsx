"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, type RefObject } from "react";
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Euler,
  Group,
  type InstancedMesh,
  Line,
  LineBasicMaterial,
  LineDashedMaterial,
  LineLoop,
  type LineSegments,
  type Mesh,
  type MeshBasicMaterial,
  Object3D,
  type Points,
  Quaternion,
  Vector3,
} from "three";
import { prefersReducedMotion } from "@/components/motion/useInView";
import { Airliner } from "./Airliner";
import { AvtJet } from "./AvtJet";
import { makeDotTexture } from "./Career";
import SceneCanvas from "./SceneCanvas";
import { Contrails, Lights } from "./Sky";

export type SystemCategory = { id: string; label: string; items: string[]; color: string };

const TAU = Math.PI * 2;
const VIEW_H = 2 * 14 * Math.tan((32 / 2) * (Math.PI / 180));
const POOL = 20; // the biggest category
const DUST = 360;
const IMPLODE = 0.5; // s, old formation falls into the core
const BURST = 1.1; // s, new formation bursts out
const WHITE = new Color("#ffffff");
/** Seconds of orbit motion one category of scrolling adds: scrolling winds the system on. */
const SCRUB = 9;

const hash = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const easeIn = (x: number) => x * x * x;
const easeOutBack = (x: number) => {
  const c = 1.5;
  const y = x - 1;
  return 1 + (c + 1) * y * y * y + c * y * y;
};

/* ── Formations: each category gets its own kind of orbit ── */

type Shape = (u: number, out: Vector3) => Vector3;
type RingSpec = {
  euler: [number, number, number, "XYZ" | "YXZ" | "ZXY"];
  shape: Shape;
  closed: boolean;
  spin?: number; // rad/s, the ring turns in its own plane
  flow?: number; // laps/s, names travel along the ring
  nodes?: boolean; // false: a guide only
  dashed?: boolean;
};
type FormationSpec = { turn?: number; lean?: number; size: number; rings: RingSpec[]; jet?: boolean };

const circle = (r: number): Shape => (u, o) => o.set(Math.cos(u * TAU) * r, 0, Math.sin(u * TAU) * r);
const ellipse = (a: number, b: number): Shape => (u, o) => o.set(Math.cos(u * TAU) * a, 0, Math.sin(u * TAU) * b);
const arm = (phase: number, r0: number, r1: number, turns: number): Shape => (u, o) => {
  const r = r0 + (r1 - r0) * u;
  const a = phase + u * turns * TAU;
  return o.set(Math.cos(a) * r, 0, Math.sin(a) * r);
};

const FORMATIONS: Record<string, FormationSpec> = {
  // a turning globe: the global systems ride its meridians
  gds: {
    turn: 0.22,
    lean: 0.38,
    size: 2.5,
    rings: [
      ...[0, 1, 2, 3].map((i): RingSpec => ({ euler: [Math.PI / 2, (i * Math.PI) / 4, 0, "YXZ"], shape: circle(3.05), closed: true, flow: 0.035 * (i % 2 ? -1 : 1) })),
      { euler: [0, 0, 0, "XYZ"], shape: circle(3.05), closed: true, nodes: false, dashed: true },
      { euler: [0, 0, 0, "XYZ"], shape: circle(2.15), closed: true, nodes: false, dashed: true, spin: -0.3 },
    ],
  },
  // a crown of direct connections around the core
  ndc: {
    size: 1.25,
    rings: [
      { euler: [1.18, 0, 0.06, "XYZ"], shape: circle(2.95), closed: true, flow: 0.018 },
      { euler: [1.18, 0, 0.06, "XYZ"], shape: circle(1.55), closed: true, spin: -0.35, nodes: false, dashed: true },
    ],
  },
  // a two-armed galaxy of direct APIs
  xml: {
    size: 1,
    rings: [
      { euler: [1.1, 0, 0, "XYZ"], shape: arm(0, 1.05, 3.2, 0.8), closed: false, spin: 0.11 },
      { euler: [1.1, 0, 0, "XYZ"], shape: arm(Math.PI, 1.05, 3.2, 0.8), closed: false, spin: 0.11 },
    ],
  },
  // an atom: three crossing orbits
  ota: {
    size: 1,
    rings: [0, 1, 2].map((i): RingSpec => ({
      euler: [0.62, 0, ((i - 1) * Math.PI) / 3, "ZXY"],
      shape: circle(3.3),
      closed: true,
      flow: 0.02 * (i % 2 ? -1 : 1),
    })),
  },
  // a loop the AirviaTech jet flies, charters along it
  charter: {
    size: 1.25,
    jet: true,
    rings: [
      { euler: [0.78, 0, -0.08, "XYZ"], shape: ellipse(3.35, 2.6), closed: true, flow: 0.014 },
      { euler: [0.78, 0, -0.08, "XYZ"], shape: ellipse(2.75, 2.0), closed: true, nodes: false, dashed: true, spin: 0.05 },
    ],
  },
};

type Ring = RingSpec & { tilt: Quaternion; group: Group; spinGroup: Group; line: Line; members: number };
type Formation = Omit<FormationSpec, "rings"> & {
  leanQ: Quaternion;
  color: Color;
  root: Group;
  rings: Ring[];
  slots: { ring: number; u: number }[]; // where each name sits
  jetRing: Ring | null;
};

function buildFormation(cat: SystemCategory): Formation {
  const spec = FORMATIONS[cat.id] ?? FORMATIONS.ndc;
  const color = new Color(cat.color);
  const root = new Group();
  const tmp = new Vector3();
  const rings: Ring[] = spec.rings.map((r) => {
    const tilt = new Quaternion().setFromEuler(new Euler(r.euler[0], r.euler[1], r.euler[2], r.euler[3]));
    const group = new Group();
    group.quaternion.copy(tilt);
    const spinGroup = new Group();
    group.add(spinGroup);
    const steps = 160;
    const pts = new Float32Array((steps + (r.closed ? 0 : 1)) * 3);
    for (let s = 0; s < pts.length / 3; s++) {
      r.shape(s / steps, tmp);
      pts.set([tmp.x, tmp.y, tmp.z], s * 3);
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(pts, 3));
    const mat = r.dashed
      ? new LineDashedMaterial({ color, transparent: true, opacity: 0, dashSize: 0.08, gapSize: 0.12, blending: AdditiveBlending, depthWrite: false })
      : new LineBasicMaterial({ color, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false });
    const line = r.closed ? new LineLoop(g, mat) : new Line(g, mat);
    if (r.dashed) line.computeLineDistances();
    spinGroup.add(line);
    root.add(group);
    return { ...r, tilt, group, spinGroup, line, members: 0 };
  });

  // spread the names over the rings that carry them
  const carriers = rings.filter((r) => r.nodes !== false);
  const slots: Formation["slots"] = [];
  cat.items.forEach((_, k) => {
    const r = carriers[k % carriers.length];
    r.members++;
    slots.push({ ring: rings.indexOf(r), u: 0 });
  });
  const seen = new Map<number, number>();
  slots.forEach((s) => {
    const r = rings[s.ring];
    const j = seen.get(s.ring) ?? 0;
    seen.set(s.ring, j + 1);
    // open arms: keep clear of both ends; rings: even spacing, each ring offset a little
    // closed rings: even spacing, each carrier ring shifted by its share so rings don't start in step
    const share = carriers.indexOf(r) / carriers.length;
    s.u = r.closed ? (j + share) / r.members : (j + 0.5) / r.members;
  });

  root.rotation.x = spec.lean ?? 0;
  const leanQ = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), spec.lean ?? 0);
  return { ...spec, leanQ, color, root, rings, slots, jetRing: spec.jet ? rings[0] : null };
}

function Systems({
  categories,
  active,
  labels,
  scroll,
  revealed,
  focus,
}: {
  categories: SystemCategory[];
  active: number;
  labels: RefObject<(HTMLDivElement | null)[]>;
  scroll?: RefObject<number>;
  revealed: boolean;
  focus: number;
}) {
  const { size, camera, invalidate, clock } = useThree();
  const reduced = useMemo(() => prefersReducedMotion(), []);
  const tex = useMemo(() => makeDotTexture(), []);
  const formations = useMemo(() => categories.map(buildFormation), [categories]);
  const offsets = useMemo(() => {
    let o = 0;
    return categories.map((c) => {
      const at = o;
      o += c.items.length;
      return at;
    });
  }, [categories]);

  useEffect(
    () => () =>
      formations.forEach((f) =>
        f.rings.forEach((r) => {
          r.line.geometry.dispose();
          (r.line.material as LineBasicMaterial).dispose();
        }),
      ),
    [formations],
  );

  const root = useRef<Group>(null);
  const core = useRef<Mesh>(null);
  const halo = useRef<Mesh>(null);
  const shell = useRef<Mesh>(null);
  const wave = useRef<Mesh>(null);
  const nodes = useRef<InstancedMesh>(null);
  const glow = useRef<Points>(null);
  const spokes = useRef<LineSegments>(null);
  const packets = useRef<Points>(null);
  const dust = useRef<Points>(null);
  const jet = useRef<Group>(null);
  const jetBank = useRef<Group>(null);
  const pointer = useRef({ x: 0, y: 0 });

  // the supplier picked outside the canvas (e.g. a hovered badge) is brought forward
  const focused = useRef(focus);
  useEffect(() => {
    focused.current = focus;
    invalidate();
  }, [focus, invalidate]);

  // switching formations: the old one falls in, the new one bursts out
  // until revealed everything waits inside the core; revealing bursts the formation out
  const state = useRef({ cur: active, prev: active, at: revealed ? 0 : Infinity });
  useEffect(() => {
    if (!revealed || state.current.at !== Infinity) return;
    state.current.at = clock.elapsedTime;
    invalidate();
  }, [revealed, clock, invalidate]);
  useEffect(() => {
    const s = state.current;
    if (s.cur === active) return;
    s.prev = s.cur;
    s.cur = active;
    s.at = clock.elapsedTime;
    invalidate();
  }, [active, clock, invalidate]);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      pointer.current.x = e.clientX / window.innerWidth - 0.5;
      pointer.current.y = e.clientY / window.innerHeight - 0.5;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, []);

  const geos = useMemo(() => {
    const glowG = new BufferGeometry();
    glowG.setAttribute("position", new BufferAttribute(new Float32Array(POOL * 3), 3));
    glowG.setAttribute("color", new BufferAttribute(new Float32Array(POOL * 3), 3));
    const spokeG = new BufferGeometry();
    spokeG.setAttribute("position", new BufferAttribute(new Float32Array(POOL * 6), 3));
    spokeG.setAttribute("color", new BufferAttribute(new Float32Array(POOL * 6), 3));
    const packetG = new BufferGeometry();
    packetG.setAttribute("position", new BufferAttribute(new Float32Array(POOL * 3), 3));
    packetG.setAttribute("color", new BufferAttribute(new Float32Array(POOL * 3), 3));
    const dustG = new BufferGeometry();
    const d = new Float32Array(DUST * 3);
    for (let i = 0; i < DUST; i++) {
      const r = 3.5 + hash(i) * 7;
      const a = hash(i + 1) * TAU;
      const b = (hash(i + 2) - 0.5) * Math.PI;
      d.set([Math.cos(a) * Math.cos(b) * r, Math.sin(b) * r * 0.7, Math.sin(a) * Math.cos(b) * r - 3], i * 3);
    }
    dustG.setAttribute("position", new BufferAttribute(d, 3));
    return { glowG, spokeG, packetG, dustG };
  }, []);

  // scratch objects, reused every frame
  const scratch = useMemo(
    () => ({
      v: new Vector3(),
      w: new Vector3(),
      q: new Quaternion(),
      qs: new Quaternion(),
      qt: new Quaternion(),
      up: new Vector3(0, 1, 0),
      c: new Color(),
      c2: new Color(),
      dummy: new Object3D(),
      oldPos: new Float32Array(POOL * 3),
      newPos: new Float32Array(POOL * 3),
      pos: new Float32Array(POOL * 3),
      // screen-space label layout, kept between frames so tags glide apart instead of jumping
      lx: new Float32Array(POOL),
      ly: new Float32Array(POOL),
      lo: new Float32Array(POOL),
      la: new Float32Array(POOL),
      lf: new Float32Array(POOL),
      lw: new Float32Array(POOL),
      lh: new Float32Array(POOL),
      lz: new Int16Array(POOL).fill(-1), // last z-index written, so it is only set on change
      hl: new Float32Array(POOL), // highlight of each name, eased 0..1
      ls: new Uint8Array(POOL), // whether a tag is drawn highlighted, so its style is only set on change
      any: 0, // eased: is anything highlighted
      lastCat: -1,
      wind: 0, // scroll position, eased
    }),
    [],
  );

  const jetIndex = useMemo(() => formations.findIndex((f) => f.jetRing), [formations]);
  const viewW = (VIEW_H * size.width) / size.height;
  const fit = Math.min(1, (VIEW_H / 2 - 0.35) / 3.5, (viewW / 2 - 0.9) / 3.7) * (size.width < 640 ? 0.86 : 1);

  /** World-space (root-local) position of name k in formation f at time t. */
  const place = (f: Formation, k: number, t: number, out: Vector3) => {
    const slot = f.slots[k];
    const r = f.rings[slot.ring];
    r.shape(slot.u + (r.flow ?? 0) * t, out);
    scratch.qs.setFromAxisAngle(scratch.up, (r.spin ?? 0) * t);
    out.applyQuaternion(scratch.qs).applyQuaternion(r.tilt);
    scratch.qt.setFromAxisAngle(scratch.up, (f.turn ?? 0) * t);
    return out.applyQuaternion(scratch.qt).applyQuaternion(f.leanQ);
  };

  useFrame((frame, delta) => {
    const { v, w, c, c2, dummy, oldPos, newPos, pos } = scratch;
    const s = state.current;
    const t = reduced ? 8 : frame.clock.elapsedTime;
    // scrolling winds the orbits on; the eased value glides to a stop with the page
    const target = reduced ? 0 : (scroll?.current ?? 0);
    scratch.wind += (target - scratch.wind) * Math.min(1, delta * 5);
    const tt = t + scratch.wind * SCRUB;
    const lean = scratch.wind - Math.floor(scratch.wind) - 0.5; // -0.5..0.5 through a category
    const since = reduced ? 10 : t - s.at;
    const { hl } = scratch;
    const ease = reduced ? 1 : Math.min(1, delta * 9);
    for (let k = 0; k < POOL; k++) hl[k] += ((k === focused.current ? 1 : 0) - hl[k]) * ease;
    scratch.any += ((focused.current >= 0 ? 1 : 0) - scratch.any) * ease;
    const fall = s.prev === s.cur ? 1 : clamp01(since / IMPLODE);
    const cur = formations[s.cur];
    const prev = formations[s.prev];
    const nCur = categories[s.cur].items.length;
    const nPrev = categories[s.prev].items.length;
    const burstAt = (k: number) => clamp01((since - (s.prev === s.cur ? 0 : IMPLODE * 0.9) - k * 0.03) / BURST);

    const g = root.current;
    if (g) {
      g.scale.setScalar(fit);
      g.rotation.x = 0.06 + pointer.current.y * 0.12;
      g.rotation.y = pointer.current.x * 0.22 + lean * 0.35;
      g.rotation.z = lean * -0.06;
    }

    // formations: turn, spin, and fade their guides
    for (let fi = 0; fi < formations.length; fi++) {
      const f = formations[fi];
      const shown =
        fi === s.cur ? clamp01((since - (s.prev === s.cur ? 0 : IMPLODE * 0.8)) / 0.8) : fi === s.prev ? 1 - fall : 0;
      f.root.visible = shown > 0.001;
      if (!f.root.visible) continue;
      f.root.rotation.y = (f.turn ?? 0) * tt;
      for (const r of f.rings) {
        r.spinGroup.rotation.y = (r.spin ?? 0) * tt;
        (r.line.material as LineBasicMaterial).opacity = shown * (r.nodes === false ? 0.35 : 0.55);
      }
    }

    // name positions: fall from the old formation into the core, then burst out to the new one
    for (let k = 0; k < POOL; k++) {
      if (k < nPrev && fall < 1) place(prev, k, tt, v);
      else v.set(0, 0, 0);
      oldPos[k * 3] = v.x;
      oldPos[k * 3 + 1] = v.y;
      oldPos[k * 3 + 2] = v.z;
      if (k < nCur) place(cur, k, tt, v);
      else v.set(0, 0, 0);
      newPos[k * 3] = v.x;
      newPos[k * 3 + 1] = v.y;
      newPos[k * 3 + 2] = v.z;
    }

    const nodeMesh = nodes.current;
    const ga = geos.glowG.getAttribute("position") as BufferAttribute;
    const gc = geos.glowG.getAttribute("color") as BufferAttribute;
    const sa = geos.spokeG.getAttribute("position") as BufferAttribute;
    const sc = geos.spokeG.getAttribute("color") as BufferAttribute;
    const pa = geos.packetG.getAttribute("position") as BufferAttribute;
    const pc = geos.packetG.getAttribute("color") as BufferAttribute;

    for (let k = 0; k < POOL; k++) {
      let scale = 0;
      let bright = 0;
      if (fall < 1) {
        const e = easeIn(fall);
        v.set(oldPos[k * 3], oldPos[k * 3 + 1], oldPos[k * 3 + 2]).multiplyScalar(1 - e);
        scale = k < nPrev ? 1 - e * 0.7 : 0;
        bright = k < nPrev ? 1 - e * 0.5 : 0;
        c.copy(prev.color);
      } else {
        const b = burstAt(k);
        const e = easeOutBack(b);
        v.set(newPos[k * 3], newPos[k * 3 + 1], newPos[k * 3 + 2]).multiplyScalar(e);
        scale = k < nCur ? Math.min(1, b * 2) : 0;
        bright = k < nCur ? Math.min(1, b * 1.5) : 0;
        c.copy(cur.color);
      }
      pos[k * 3] = v.x;
      pos[k * 3 + 1] = v.y;
      pos[k * 3 + 2] = v.z;
      const size = (fall < 1 ? prev.size : cur.size) * scale;
      const front = clamp01((v.z / 3.5 + 1) / 2);
      // the highlighted name swells and brightens; the rest step back
      const h = hl[k];
      const dim = 1 - scratch.any * 0.6 * (1 - h);
      bright *= dim * (1 + h * 1.2);

      if (nodeMesh) {
        dummy.position.copy(v);
        dummy.scale.setScalar(size * (0.85 + front * 0.3) * (1 + h * 1.3));
        dummy.updateMatrix();
        nodeMesh.setMatrixAt(k, dummy.matrix);
        nodeMesh.setColorAt(k, c2.copy(c).lerp(WHITE, 0.35 + h * 0.4).multiplyScalar(0.4 + dim * 0.6));
      }
      ga.setXYZ(k, v.x, v.y, v.z);
      gc.setXYZ(k, c.r * bright, c.g * bright, c.b * bright);

      // spoke from the core to the name
      sa.setXYZ(k * 2, 0, 0, 0);
      sa.setXYZ(k * 2 + 1, v.x, v.y, v.z);
      const sb = bright * (0.18 + front * 0.3 + h * 0.5);
      sc.setXYZ(k * 2, c.r * sb * 0.2, c.g * sb * 0.2, c.b * sb * 0.2);
      sc.setXYZ(k * 2 + 1, c.r * sb, c.g * sb, c.b * sb);

      // a packet of content runs in along every spoke
      const f = (t * (0.32 + hash(k) * 0.25) + hash(k + 9)) % 1;
      const pe = f * f;
      pa.setXYZ(k, v.x * (1 - pe), v.y * (1 - pe), v.z * (1 - pe));
      const pb = fall < 1 ? 0 : Math.sin(f * Math.PI) * bright * 1.4;
      pc.setXYZ(k, c.r * pb + pb * 0.3, c.g * pb + pb * 0.3, c.b * pb + pb * 0.3);
    }
    if (nodeMesh) {
      nodeMesh.instanceMatrix.needsUpdate = true;
      if (nodeMesh.instanceColor) nodeMesh.instanceColor.needsUpdate = true;
    }
    ga.needsUpdate = gc.needsUpdate = sa.needsUpdate = sc.needsUpdate = pa.needsUpdate = pc.needsUpdate = true;

    // core takes the category colour; a shockwave rings out as the new formation bursts
    const burst = fall < 1 ? 0 : burstAt(0);
    c.copy(prev.color).lerp(cur.color, fall < 1 ? 0 : clamp01(burst * 2));
    const beat = Math.pow(Math.max(0, Math.sin(t * 2.4)), 10);
    const squeeze = fall < 1 ? 1 + easeIn(fall) * 0.5 : 1.5 - Math.min(0.5, burst * 1.2);
    if (core.current) core.current.scale.setScalar(squeeze * (1 + beat * 0.1));
    if (halo.current) {
      (halo.current.material as MeshBasicMaterial).color.copy(c);
      halo.current.scale.setScalar(squeeze * (2 + beat * 0.5 + Math.sin(t * 0.9) * 0.1));
    }
    if (shell.current) {
      (shell.current.material as MeshBasicMaterial).color.copy(c);
      shell.current.rotation.set(t * 0.15, t * 0.22, 0);
    }
    if (wave.current) {
      const wv = clamp01((since - IMPLODE * 0.9) / 1.2);
      const on = wv > 0 && wv < 1;
      wave.current.visible = on;
      wave.current.scale.setScalar(0.4 + easeOutBack(Math.min(1, wv)) * 4.5);
      const m = wave.current.material as MeshBasicMaterial;
      m.color.copy(cur.color);
      m.opacity = 0.65 * (1 - wv);
    }
    if (dust.current) dust.current.rotation.y = t * 0.01;

    // the jet laps the charter loop
    const j = jet.current;
    if (j) {
      const ci = jetIndex;
      const f = formations[ci];
      const vis = ci < 0 ? 0 : ci === s.cur ? (fall < 1 ? 0 : burstAt(0)) : ci === s.prev ? 1 - fall : 0;
      j.visible = vis > 0.01;
      if (j.visible && f?.jetRing) {
        const r = f.jetRing;
        const u = tt * 0.05;
        r.shape(u, v);
        r.shape(u + 0.002, w);
        w.sub(v);
        const heading = Math.atan2(-w.z, w.x);
        v.applyQuaternion(r.tilt);
        j.position.set(v.x, v.y + 0.25, v.z);
        j.quaternion.copy(r.tilt);
        j.rotateY(heading);
        j.scale.setScalar(0.21 * vis);
      }
    }
    if (jetBank.current) jetBank.current.rotation.x = -0.3;

    // names: plain DOM tags projected onto the scene, always readable
    if (g) g.updateWorldMatrix(true, false);
    const tags = labels.current;
    if (tags && g) {
      const { lx, ly, lo, la, lf, lw, lh, lz, ls } = scratch;
      const ci = fall < 1 ? s.prev : s.cur;
      const base = offsets[ci];
      const m = categories[ci].items.length;
      // hide everything else once, whenever the category on show changes
      if (scratch.lastCat !== ci) {
        tags.forEach((el, idx) => {
          if (el && (idx < base || idx >= base + m)) el.style.opacity = "0";
        });
        lo.fill(0);
        lw.fill(0);
        lz.fill(-1);
        ls.fill(0);
        scratch.lastCat = ci;
      }
      for (let k = 0; k < m; k++) {
        const el = tags[base + k];
        if (!el) continue;
        if (!lw[k]) {
          lw[k] = el.offsetWidth;
          lh[k] = el.offsetHeight;
        }
        la[k] = ci === s.cur && fall >= 1 ? Math.min(1, burstAt(k) * 1.6) : Math.max(0, 1 - fall * 1.5);
        v.set(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]);
        lf[k] = clamp01((v.z / 3.5 + 1) / 2);
        v.applyMatrix4(g.matrixWorld).project(camera);
        lx[k] = ((v.x + 1) / 2) * size.width;
        ly[k] = ((1 - v.y) / 2) * size.height - lh[k] * 0.85; // tag sits just above its light
        lo[k] *= 0.92; // relax back toward the light
      }
      // push overlapping tags apart vertically, starting from last frame's layout
      for (let it = 0; it < 4; it++)
        for (let a = 0; a < m; a++)
          for (let b = a + 1; b < m; b++) {
            if (la[a] < 0.2 || la[b] < 0.2) continue;
            if (Math.abs(lx[a] - lx[b]) > (lw[a] + lw[b]) / 2 + 4) continue;
            const dy = ly[a] + lo[a] - (ly[b] + lo[b]);
            const need = (lh[a] + lh[b]) / 2 + 3 - Math.abs(dy);
            if (need <= 0) continue;
            const dir = dy === 0 ? (lf[a] > lf[b] ? 1 : -1) : Math.sign(dy);
            // a highlighted tag holds its place; the other one makes way
            const wa = hl[a] > 0.5 ? 0 : hl[b] > 0.5 ? 1 : 0.5;
            lo[a] += need * wa * dir;
            lo[b] -= need * (1 - wa) * dir;
          }
      for (let k = 0; k < m; k++) {
        const el = tags[base + k];
        if (!el) continue;
        // keep every tag inside the stage
        const half = lh[k] / 2 + 4;
        lo[k] = Math.min(size.height - half - 8, Math.max(half, ly[k] + lo[k])) - ly[k];
        lx[k] = Math.min(size.width - lw[k] / 2 - 4, Math.max(lw[k] / 2 + 4, lx[k]));
        const h = hl[k];
        const dim = 1 - scratch.any * 0.65 * (1 - h);
        el.style.transform = `translate3d(${lx[k].toFixed(1)}px, ${(ly[k] + lo[k]).toFixed(1)}px, 0) translate(-50%, -50%) scale(${(0.88 + lf[k] * 0.14 + h * 0.32).toFixed(3)})`;
        el.style.opacity = (la[k] * Math.min(1, (0.68 + lf[k] * 0.32) * dim + h)).toFixed(3);
        const on = h > 0.5 ? 1 : 0;
        if (on !== ls[k]) {
          ls[k] = on;
          el.style.background = on ? categories[ci].color : "";
          el.style.borderColor = on ? "rgb(255 255 255 / 0.7)" : "";
          el.style.color = on ? "#12152c" : "";
        }
        const z = on ? 200 : 10 + Math.round(lf[k] * 60);
        if (z !== lz[k]) {
          lz[k] = z;
          el.style.zIndex = String(z);
        }
      }
    }
  });

  return (
    <>
      <points ref={dust} geometry={geos.dustG}>
        <pointsMaterial map={tex} size={0.05} color="#9fd6e8" transparent opacity={0.45} depthWrite={false} blending={AdditiveBlending} />
      </points>
      <group ref={root}>
        <mesh ref={core}>
          <icosahedronGeometry args={[0.32, 4]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
        <mesh ref={halo}>
          <icosahedronGeometry args={[0.32, 3]} />
          <meshBasicMaterial transparent opacity={0.22} blending={AdditiveBlending} depthWrite={false} />
        </mesh>
        <mesh ref={shell} scale={2.6}>
          <icosahedronGeometry args={[0.32, 1]} />
          <meshBasicMaterial wireframe transparent opacity={0.22} />
        </mesh>
        <mesh ref={wave} visible={false}>
          <ringGeometry args={[0.96, 1, 128]} />
          <meshBasicMaterial transparent side={DoubleSide} blending={AdditiveBlending} depthWrite={false} />
        </mesh>

        {formations.map((f) => (
          <primitive key={f.root.uuid} object={f.root} />
        ))}

        <lineSegments ref={spokes} geometry={geos.spokeG}>
          <lineBasicMaterial vertexColors transparent blending={AdditiveBlending} depthWrite={false} />
        </lineSegments>
        <instancedMesh ref={nodes} args={[undefined, undefined, POOL]}>
          <sphereGeometry args={[0.07, 12, 12]} />
          <meshBasicMaterial toneMapped={false} />
        </instancedMesh>
        <points ref={glow} geometry={geos.glowG}>
          <pointsMaterial map={tex} size={0.75} vertexColors transparent depthWrite={false} blending={AdditiveBlending} />
        </points>
        <points ref={packets} geometry={geos.packetG}>
          <pointsMaterial map={tex} size={0.26} vertexColors transparent depthWrite={false} blending={AdditiveBlending} />
        </points>

        {jetIndex >= 0 && (
          <group ref={jet} visible={false}>
            <group ref={jetBank}>
              <Suspense fallback={<Airliner />}>
                <AvtJet />
                <Contrails x={-4} y={-0.27} z={0.74} />
              </Suspense>
            </group>
          </group>
        )}
      </group>
    </>
  );
}

/**
 * One stage for every supplier category. Each category has its own formation
 * (a globe, a crown, a galaxy, an atom, a flight loop); switching collapses
 * the old one into the AirviaTech core and bursts the new one out.
 * Supplier names are DOM tags projected onto the scene, so they stay sharp
 * and always on show.
 */
export function SupplierSystems({
  categories,
  active,
  scroll,
  revealed = true,
  focus = -1,
  className,
}: {
  categories: SystemCategory[];
  active: number;
  /** Scroll position through the categories (0..n), read every frame. */
  scroll?: RefObject<number>;
  /** False keeps the formation folded into the core; turning true bursts it out. */
  revealed?: boolean;
  /** Index of a name in the active category to bring forward, or -1. */
  focus?: number;
  className?: string;
}) {
  const labels = useRef<(HTMLDivElement | null)[]>([]);
  let i = 0;
  return (
    <div className={`${className ?? ""} overflow-hidden`}>
      <SceneCanvas className="absolute inset-0" camera={{ position: [0, 0, 14], fov: 32 }}>
        <Lights />
        <Systems categories={categories} active={active} labels={labels} scroll={scroll} revealed={revealed} focus={focus} />
      </SceneCanvas>
      {categories.map((c) =>
        c.items.map((name) => {
          const at = i++;
          return (
            <div
              key={`${c.id}-${name}`}
              ref={(el) => {
                labels.current[at] = el;
              }}
              aria-hidden="true"
              className="pointer-events-none absolute left-0 top-0 whitespace-nowrap rounded-full border border-white/15 bg-ink-950/85 px-2 py-0.5 text-[10px] font-medium text-white opacity-0 shadow-[0_6px_18px_-10px_rgb(0_0_0/0.8)] sm:text-[11px]"
            >
              {name}
            </div>
          );
        }),
      )}
    </div>
  );
}
