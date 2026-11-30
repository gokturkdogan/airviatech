"use client";

import { useGLTF } from "@react-three/drei";
import { useMemo } from "react";
import type { Material, Mesh, MeshStandardMaterial, Object3D } from "three";

/**
 * AirviaTech's own Boeing 737 MAX 8 (TC-AVT livery), loaded from
 * /public/models/avt737. Normalised to the same frame as <Airliner />:
 * nose +X, up +Y, centred, about 6 units long.
 */
export const AVT_JET_URL = "/models/avt737/737_AVT.gltf";

const GEAR = /^(Roda|Landing Gear)$/;

export function AvtJet({ gear = false }: { gear?: boolean }) {
  const { scene } = useGLTF(AVT_JET_URL);

  const model = useMemo(() => {
    const root = scene.clone(true);
    root.traverse((o: Object3D) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh) return;
      const mats = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as Material[];
      // gear up in cruise
      if (!gear && mats.some((m) => GEAR.test(m.name))) mesh.visible = false;
      mats.forEach((m) => {
        const std = m as MeshStandardMaterial;
        if ("envMapIntensity" in std) std.envMapIntensity = 1.1;
      });
    });
    return root;
  }, [scene, gear]);

  // model space: nose +Z, fuselage centre ≈ (0, 0.7, -0.3), length ≈ 7.7
  return (
    <group rotation={[0, Math.PI / 2, 0]} scale={0.78}>
      <primitive object={model} position={[0, -0.7, 0.3]} />
    </group>
  );
}

useGLTF.preload(AVT_JET_URL);
