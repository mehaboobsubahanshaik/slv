"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { BAY_RADIUS, BAY_WIDTH, type Department } from "@/lib/departments";
import { useShowroom } from "@/lib/stores/showroom";
import { damp, setCursor } from "../common/utils";
import { glowTexture, labelTexture, signTexture } from "../textures";
import { gesture } from "./interaction";

/* ---- shared geometry & materials (one copy for the whole showroom) ------- */
const pedestalGeo = new THREE.CylinderGeometry(0.34, 0.4, 0.95, 28);
const pedestalCapGeo = new THREE.CylinderGeometry(0.43, 0.43, 0.05, 28);
const labelGeo = new THREE.PlaneGeometry(0.8, 0.2);
const unitPlane = new THREE.PlaneGeometry(1, 1);
const unitBox = new THREE.BoxGeometry(1, 1, 1);

export const MAT = {
  darkMetal: new THREE.MeshStandardMaterial({ color: "#131316", metalness: 0.7, roughness: 0.35 }),
  panel: new THREE.MeshStandardMaterial({ color: "#0d1311", metalness: 0.3, roughness: 0.7 }),
  platform: new THREE.MeshStandardMaterial({ color: "#101113", metalness: 0.6, roughness: 0.3 }),
  gold: new THREE.MeshStandardMaterial({
    color: "#e2b857",
    metalness: 0.9,
    roughness: 0.25,
    emissive: "#6b4d12",
    emissiveIntensity: 0.55,
  }),
  white: new THREE.MeshStandardMaterial({ color: "#f1f1ee", metalness: 0.1, roughness: 0.45 }),
  black: new THREE.MeshStandardMaterial({ color: "#0b0b0d", metalness: 0.5, roughness: 0.4 }),
  chrome: new THREE.MeshStandardMaterial({ color: "#c9ccd2", metalness: 1, roughness: 0.18 }),
  wood: new THREE.MeshStandardMaterial({ color: "#3a2a1c", metalness: 0.1, roughness: 0.7 }),
  hit: new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
};
export const GEO = { unitPlane, unitBox };

const emissiveCache = new Map<string, THREE.MeshBasicMaterial>();
/** Unlit, glowing material (LED strips, neon accents). */
export function glowMat(color: string) {
  let m = emissiveCache.get(color);
  if (!m) {
    m = new THREE.MeshBasicMaterial({ color, toneMapped: false });
    emissiveCache.set(color, m);
  }
  return m;
}

/** Display pedestal with an engraved label and a glow that answers hover/selection. */
export function Pedestal({
  label,
  accent,
  hovered,
  selected,
}: {
  label: string;
  accent: string;
  hovered: boolean;
  selected: boolean;
}) {
  const labelMat = useMemo(
    () => new THREE.MeshBasicMaterial({ map: labelTexture({ text: label }), transparent: true, toneMapped: false }),
    [label],
  );
  const halo = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: glowTexture(accent),
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    [accent],
  );
  const haloRef = useRef<THREE.Mesh>(null!);
  useFrame((_, dt) => {
    const to = selected ? 1 : hovered ? 0.75 : 0.22;
    halo.opacity += (to - halo.opacity) * damp(8, dt);
    if (haloRef.current) haloRef.current.scale.setScalar(1.7 + halo.opacity * 0.9);
  });
  return (
    <group>
      <mesh geometry={pedestalGeo} material={MAT.darkMetal} position={[0, 0.475, 0]} />
      <mesh geometry={pedestalCapGeo} material={MAT.gold} position={[0, 0.975, 0]} />
      <mesh geometry={labelGeo} material={labelMat} position={[0, 0.6, 0.392]} rotation={[-0.06, 0, 0]} />
      <mesh ref={haloRef} geometry={unitPlane} material={halo} position={[0, 1.01, 0]} rotation={[-Math.PI / 2, 0, 0]} />
    </group>
  );
}

/** Invisible box that makes a small display easy to tap on touch screens. */
export function HitBox({ size, position }: { size: [number, number, number]; position?: [number, number, number] }) {
  return <mesh geometry={unitBox} material={MAT.hit} scale={size} position={position} />;
}

/**
 * The architecture every department shares: raised platform, back wall with
 * LED trim, side fins and a neon sign. Clicking a bay from the hub (or from
 * another department) walks the camera over to it.
 */
export function BayShell({ dept, lights, children }: { dept: Department; lights: boolean; children: ReactNode }) {
  const [hovered, setHovered] = useState(false);
  const sign = useRef<THREE.Group>(null!);
  const th = THREE.MathUtils.degToRad(dept.theta);
  const signMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: signTexture({ title: dept.name, accent: dept.accent }),
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      }),
    [dept],
  );
  const led = glowMat(dept.accent);
  const W = BAY_WIDTH + 0.6;

  useFrame((state, dt) => {
    if (!sign.current) return;
    const active = useShowroom.getState().dept === dept.id;
    const to = hovered ? 1.08 : active ? 1.03 : 1;
    const s = sign.current.scale.x + (to - sign.current.scale.x) * damp(8, dt);
    sign.current.scale.setScalar(s);
    signMat.opacity = 0.86 + Math.sin(state.clock.elapsedTime * 2.2 + dept.theta) * 0.06 + (hovered ? 0.08 : 0);
  });

  return (
    <group
      position={[Math.sin(th) * BAY_RADIUS, 0, -Math.cos(th) * BAY_RADIUS]}
      rotation={[0, -th, 0]}
      onClick={(e) => {
        const s = useShowroom.getState();
        if (s.dept === dept.id) return;
        e.stopPropagation();
        if (gesture.moved) return;
        s.goDept(dept.id);
      }}
      onPointerOver={(e) => {
        if (useShowroom.getState().dept === dept.id) return;
        e.stopPropagation();
        setHovered(true);
        setCursor(true);
        useShowroom.getState().setHover(dept.id, null);
      }}
      onPointerOut={() => {
        if (!hovered) return;
        setHovered(false);
        setCursor(false);
        useShowroom.getState().setHover(null, null);
      }}
    >
      {/* platform + front LED edge */}
      <mesh geometry={unitBox} material={MAT.platform} scale={[W, 0.12, 4.9]} position={[0, 0.06, 2.35]} />
      <mesh geometry={unitBox} material={led} scale={[W, 0.025, 0.05]} position={[0, 0.125, 4.78]} />
      {/* back wall + LED frame */}
      <mesh geometry={unitBox} material={MAT.panel} scale={[W, 5.9, 0.24]} position={[0, 2.95, -0.12]} />
      <mesh geometry={unitBox} material={led} scale={[W - 0.3, 0.03, 0.03]} position={[0, 4.3, 0.02]} />
      <mesh geometry={unitBox} material={led} scale={[0.03, 4.2, 0.03]} position={[-W / 2 + 0.15, 2.2, 0.02]} />
      <mesh geometry={unitBox} material={led} scale={[0.03, 4.2, 0.03]} position={[W / 2 - 0.15, 2.2, 0.02]} />
      {/* side fins */}
      {[-1, 1].map((s) => (
        <group key={s} position={[s * (W / 2 + 0.1), 0, 0]}>
          <mesh geometry={unitBox} material={MAT.panel} scale={[0.2, 5.9, 2.8]} position={[0, 2.95, 1.28]} />
          <mesh geometry={unitBox} material={MAT.gold} scale={[0.22, 0.06, 2.82]} position={[0, 5.9, 1.28]} />
          <mesh geometry={unitBox} material={led} scale={[0.03, 5.6, 0.03]} position={[-s * 0.11, 2.9, 2.66]} />
        </group>
      ))}
      {/* neon sign */}
      <group ref={sign} position={[0, 5.08, 0.06]}>
        <mesh geometry={unitPlane} material={signMat} scale={[6.9, 1.4375, 1]} />
      </group>
      {lights && <pointLight position={[0, 3.4, 3.4]} color={dept.accent} intensity={26} distance={12} decay={2} />}
      <group position={[0, 0.12, 0]}>{children}</group>
    </group>
  );
}
