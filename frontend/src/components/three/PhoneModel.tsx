"use client";

import { useMemo } from "react";
import * as THREE from "three";
import type { ThreeElements } from "@react-three/fiber";
import { screenTexture } from "./textures";

/**
 * A lightweight procedural smartphone: bevelled body, wallpaper screen and a
 * camera island on the back. All handsets share one set of geometries, so a
 * wall of them costs only a few draw calls each and no downloads.
 * The screen faces +Z; rotate the group by PI on Y to present the back.
 */
export const PHONE_W = 0.72;
export const PHONE_H = 1.5;
const D = 0.07;

function roundedRect(w: number, h: number, r: number) {
  const s = new THREE.Shape();
  const x = -w / 2,
    y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

type Geos = {
  body: THREE.BufferGeometry;
  screen: THREE.BufferGeometry;
  island: THREE.BufferGeometry;
  lens: THREE.BufferGeometry;
  lensGlass: THREE.BufferGeometry;
};
let geos: Geos | null = null;

function geometries(): Geos {
  if (geos) return geos;
  const body = new THREE.ExtrudeGeometry(roundedRect(PHONE_W, PHONE_H, 0.11), {
    depth: D,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 2,
    curveSegments: 8,
  });
  body.translate(0, 0, -D / 2);

  const sw = PHONE_W - 0.045,
    sh = PHONE_H - 0.045;
  const screen = new THREE.ShapeGeometry(roundedRect(sw, sh, 0.09), 8);
  const uv = screen.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) / sw + 0.5, uv.getY(i) / sh + 0.5);
  }

  const island = new THREE.ExtrudeGeometry(roundedRect(0.3, 0.38, 0.085), {
    depth: 0.016,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 1,
    curveSegments: 6,
  });
  const lens = new THREE.CylinderGeometry(0.058, 0.058, 0.02, 20);
  lens.rotateX(Math.PI / 2);
  const lensGlass = new THREE.CircleGeometry(0.038, 20);
  geos = { body, screen, island, lens, lensGlass };
  return geos;
}

const bodyMats = new Map<string, THREE.MeshStandardMaterial>();
function bodyMaterial(color: string) {
  let m = bodyMats.get(color);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, metalness: 0.55, roughness: 0.3 });
    bodyMats.set(color, m);
  }
  return m;
}
const lensMat = new THREE.MeshStandardMaterial({ color: "#0b0b0e", metalness: 0.9, roughness: 0.18 });
const glassMat = new THREE.MeshStandardMaterial({
  color: "#16233a",
  metalness: 1,
  roughness: 0.05,
  emissive: "#0a1630",
  emissiveIntensity: 0.6,
});

const LENS_SPOTS: [number, number][] = [
  [-0.07, 0.09],
  [-0.07, -0.09],
  [0.075, 0.0],
];

type Props = ThreeElements["group"] & {
  color?: string;
  lenses?: 2 | 3;
};

export function PhoneModel({ color = "#8d86ad", lenses = 3, ...props }: Props) {
  const g = geometries();
  const body = bodyMaterial(color);
  const screenMat = useMemo(
    () => new THREE.MeshBasicMaterial({ map: screenTexture(color), toneMapped: false }),
    [color],
  );
  return (
    <group {...props}>
      <mesh geometry={g.body} material={body} />
      <mesh geometry={g.screen} material={screenMat} position={[0, 0, D / 2 + 0.0135]} />
      {/* camera island on the back (−Z side) */}
      <group position={[0.17, 0.47, -D / 2 - 0.012]} rotation={[0, Math.PI, 0]}>
        <mesh geometry={g.island} material={body} />
        {LENS_SPOTS.slice(0, lenses).map(([x, y], i) => (
          <group key={i} position={[x, y, 0.03]}>
            <mesh geometry={g.lens} material={lensMat} />
            <mesh geometry={g.lensGlass} material={glassMat} position={[0, 0, 0.0105]} />
          </group>
        ))}
      </group>
    </group>
  );
}
