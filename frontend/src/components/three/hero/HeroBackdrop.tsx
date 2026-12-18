"use client";

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { BRANDS } from "@/lib/brands";
import type { Quality } from "@/lib/stores/quality";
import { PhoneModel } from "../PhoneModel";
import { glowTexture } from "../textures";
import { mulberry32 } from "../common/utils";
import { Particles } from "../common/Particles";
import { heroState } from "./heroState";

const GOLD = "#e2b857";

/** Thin square frame, used for the SLV diamond and the corridor arches. */
function Frame({ w, h, t = 0.05, color = GOLD, opacity = 1 }: { w: number; h: number; t?: number; color?: string; opacity?: number }) {
  const mat = useMemo(
    () => new THREE.MeshBasicMaterial({ color, toneMapped: false, transparent: opacity < 1, opacity }),
    [color, opacity],
  );
  return (
    <group>
      <mesh material={mat} position={[0, h / 2, 0]}>
        <boxGeometry args={[w + t, t, t]} />
      </mesh>
      <mesh material={mat} position={[0, -h / 2, 0]}>
        <boxGeometry args={[w + t, t, t]} />
      </mesh>
      <mesh material={mat} position={[-w / 2, 0, 0]}>
        <boxGeometry args={[t, h, t]} />
      </mesh>
      <mesh material={mat} position={[w / 2, 0, 0]}>
        <boxGeometry args={[t, h, t]} />
      </mesh>
    </group>
  );
}

/** The gateway behind the ambassador: SLV's diamond inside turning gold rings. */
function Portal() {
  const rings = useRef<THREE.Group>(null!);
  const diamond = useRef<THREE.Group>(null!);
  const ringMat = useMemo(() => new THREE.MeshBasicMaterial({ color: GOLD, toneMapped: false }), []);
  const leafMat = useMemo(
    () => new THREE.MeshBasicMaterial({ color: "#3fcf8e", toneMapped: false, transparent: true, opacity: 0.7 }),
    [],
  );
  const halo = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: glowTexture("#e9b94e"),
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    [],
  );
  const haloGreen = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: glowTexture("#1fa56a"),
        transparent: true,
        opacity: 0.35,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    [],
  );

  useFrame((state, dt) => {
    const t = state.clock.elapsedTime;
    const boost = 1 + heroState.enter * 6;
    if (rings.current) {
      const [a, b, c] = rings.current.children;
      a.rotation.z += dt * 0.12 * boost;
      b.rotation.z -= dt * 0.08 * boost;
      b.rotation.x = Math.sin(t * 0.35) * 0.22;
      c.rotation.z += dt * 0.05 * boost;
      c.rotation.y = Math.cos(t * 0.28) * 0.3;
      const s = 1 + heroState.scroll * 0.25 + heroState.enter * 1.2;
      rings.current.scale.setScalar(s);
    }
    if (diamond.current) {
      diamond.current.rotation.z = Math.PI / 4 + Math.sin(t * 0.25) * 0.04;
      diamond.current.rotation.y = Math.sin(t * 0.4) * 0.18;
    }
  });

  return (
    <group position={[0, 1.9, -3.2]}>
      <mesh material={haloGreen} position={[0, 0, -2.5]} renderOrder={-2}>
        <planeGeometry args={[26, 18]} />
      </mesh>
      <mesh material={halo} position={[0, 0.1, -0.6]} renderOrder={-1}>
        <planeGeometry args={[13, 13]} />
      </mesh>
      <group ref={rings}>
        <mesh material={ringMat}>
          <torusGeometry args={[3.55, 0.022, 8, 120]} />
        </mesh>
        <mesh material={ringMat}>
          <torusGeometry args={[4.15, 0.012, 8, 120, Math.PI * 1.55]} />
        </mesh>
        <mesh material={leafMat}>
          <torusGeometry args={[4.75, 0.01, 8, 120, Math.PI * 1.2]} />
        </mesh>
      </group>
      <group ref={diamond} position={[0, 0, -0.4]}>
        <Frame w={3.7} h={3.7} t={0.03} opacity={0.55} />
        <group scale={0.86}>
          <Frame w={3.7} h={3.7} t={0.015} color="#fff3cf" opacity={0.22} />
        </group>
      </group>
    </group>
  );
}

/** A receding aisle of gold arches lined with softly lit product boxes. */
function Corridor({ quality }: { quality: Quality }) {
  const arches = quality === "low" ? 6 : 10;
  const boxes = quality === "low" ? 70 : quality === "medium" ? 140 : 220;

  const mesh = useMemo(() => {
    const rnd = mulberry32(11);
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.2 });
    const inst = new THREE.InstancedMesh(geo, mat, boxes);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const palette = ["#e2b857", "#f6e3a6", "#1fa56a", "#f2f2f2", "#2b2b30", "#c99a36", "#3fcf8e", "#8a8a94"];
    const col = new THREE.Color();
    for (let i = 0; i < boxes; i++) {
      const side = rnd() < 0.5 ? -1 : 1;
      const shelf = Math.floor(rnd() * 4);
      const x = side * (5.2 + rnd() * 0.5);
      const y = -1.1 + shelf * 1.15 + 0.2;
      const z = -13 - rnd() * 30;
      const s = new THREE.Vector3(0.25 + rnd() * 0.3, 0.3 + rnd() * 0.5, 0.25 + rnd() * 0.4);
      m.compose(new THREE.Vector3(x, y + s.y / 2, z), q, s);
      inst.setMatrixAt(i, m);
      col.set(palette[Math.floor(rnd() * palette.length)]).multiplyScalar(0.18 + rnd() * 0.3);
      inst.setColorAt(i, col);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    return inst;
  }, [boxes]);

  const shelfMat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#15151a", roughness: 0.6, metalness: 0.4 }), []);

  return (
    <group>
      {Array.from({ length: arches }, (_, i) => {
        const z = -12 - i * 3.6;
        return (
          <group key={i} position={[0, 1.6, z]}>
            <Frame w={10.2} h={6.6} t={0.07} opacity={Math.max(0.08, 0.5 - i * 0.05)} />
          </group>
        );
      })}
      {[-1, 1].map((side) =>
        [0, 1, 2, 3].map((shelf) => (
          <mesh key={`${side}-${shelf}`} material={shelfMat} position={[side * 5.45, -1.12 + shelf * 1.15, -28]}>
            <boxGeometry args={[1.1, 0.06, 32]} />
          </mesh>
        )),
      )}
      <primitive object={mesh} />
    </group>
  );
}

/** Polished floor with a faint gold grid that fades into the fog. */
function Floor() {
  const mat = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#08090a";
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = "rgba(226,184,87,0.22)";
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, 254, 254);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(36, 48);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.28, metalness: 0.75, color: "#b9b9b9" });
  }, []);
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.62, -14]} material={mat}>
      <planeGeometry args={[72, 96]} />
    </mesh>
  );
}

/** A slow galaxy of handsets orbiting in the distance behind the ambassador. */
function PhoneOrbit({ quality }: { quality: Quality }) {
  const ref = useRef<THREE.Group>(null!);
  const count = quality === "low" ? 6 : 10;
  const phones = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const a = (i / count) * Math.PI * 2;
        return { a, brand: BRANDS[(i * 3) % BRANDS.length], lift: Math.sin(i * 2.1) * 0.7 };
      }),
    [count],
  );
  useFrame((state, dt) => {
    if (!ref.current) return;
    ref.current.rotation.y += dt * (0.07 + heroState.enter * 0.8);
    ref.current.children.forEach((child, i) => {
      child.rotation.y += dt * 0.35;
      child.position.y = phones[i].lift + Math.sin(state.clock.elapsedTime * 0.5 + i) * 0.25;
    });
  });
  return (
    <group position={[0, 3.4, -19]} rotation={[0.2, 0, -0.06]}>
      <group ref={ref}>
        {phones.map((p, i) => (
          <group key={i} position={[Math.cos(p.a) * 10, p.lift, Math.sin(p.a) * 10]}>
            <PhoneModel color={p.brand.phone} scale={1.1} rotation={[0.2, p.a, 0.15]} />
          </group>
        ))}
      </group>
    </group>
  );
}

export function HeroBackdrop({ quality }: { quality: Quality }) {
  return (
    <group>
      <Portal />
      <Corridor quality={quality} />
      <Floor />
      <PhoneOrbit quality={quality} />
      <Particles
        count={quality === "low" ? 80 : quality === "medium" ? 170 : 300}
        box={[11, 4.5, 10]}
        center={[0, 2.4, -5]}
        size={quality === "low" ? 0.11 : 0.085}
      />
    </group>
  );
}
