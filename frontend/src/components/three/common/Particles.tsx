"use client";

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { glowTexture } from "../textures";
import { mulberry32 } from "./utils";

type Props = {
  count?: number;
  /** half extents of the volume and its centre */
  box?: [number, number, number];
  center?: [number, number, number];
  size?: number;
  speed?: number;
  seed?: number;
};

/** Drifting gold-and-green dust that gives the dark hall a sense of depth. */
export function Particles({
  count = 220,
  box = [10, 4, 9],
  center = [0, 2.5, -5],
  size = 0.09,
  speed = 0.12,
  seed = 7,
}: Props) {
  const ref = useRef<THREE.Points>(null!);
  const { geometry, material } = useMemo(() => {
    const rnd = mulberry32(seed);
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const gold = new THREE.Color("#f3d48a");
    const leaf = new THREE.Color("#63d9a4");
    const white = new THREE.Color("#ffffff");
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (rnd() * 2 - 1) * box[0];
      positions[i * 3 + 1] = (rnd() * 2 - 1) * box[1];
      positions[i * 3 + 2] = (rnd() * 2 - 1) * box[2];
      const pick = rnd();
      const c = pick < 0.62 ? gold : pick < 0.86 ? leaf : white;
      const k = 0.35 + rnd() * 0.65;
      colors[i * 3] = c.r * k;
      colors[i * 3 + 1] = c.g * k;
      colors[i * 3 + 2] = c.b * k;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    const material = new THREE.PointsMaterial({
      size,
      map: glowTexture("#ffffff"),
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
      toneMapped: false,
    });
    return { geometry, material };
  }, [count, box, size, seed]);

  useFrame((_, dt) => {
    const pos = geometry.attributes.position as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    const rise = speed * Math.min(dt, 0.05);
    for (let i = 1; i < arr.length; i += 3) {
      arr[i] += rise * (0.4 + ((i * 7919) % 13) / 13);
      if (arr[i] > box[1]) arr[i] = -box[1];
    }
    pos.needsUpdate = true;
    if (ref.current) ref.current.rotation.y += dt * 0.01;
  });

  return <points ref={ref} geometry={geometry} material={material} position={center} frustumCulled={false} />;
}
