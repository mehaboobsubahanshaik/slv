"use client";

import type { ReactNode } from "react";
import * as THREE from "three";
import { PhoneModel } from "../PhoneModel";
import { MAT, glowMat } from "./parts";

/**
 * Small procedural stand-ins for each gadget category, built from primitives
 * so the Gadget World shelves are populated without any downloaded models.
 * Each prop is roughly 0.6 units tall and centred on its origin.
 */
const screenGlow = glowMat("#7fe0b0");
const warmGlow = glowMat("#fff1c4");
const goldGlow = glowMat("#e2b857");
const rubber = new THREE.MeshStandardMaterial({ color: "#1d1f24", metalness: 0.2, roughness: 0.6 });
const leafRubber = new THREE.MeshStandardMaterial({ color: "#1f8f62", metalness: 0.2, roughness: 0.55 });
const fabric = new THREE.MeshStandardMaterial({ color: "#2a2d33", metalness: 0.05, roughness: 0.95 });

function Watch() {
  return (
    <group>
      <mesh material={rubber} scale={[0.78, 1.25, 1]}>
        <torusGeometry args={[0.2, 0.05, 10, 32]} />
      </mesh>
      <mesh material={MAT.chrome} position={[0, 0, 0.2]}>
        <boxGeometry args={[0.27, 0.32, 0.09]} />
      </mesh>
      <mesh material={screenGlow} position={[0, 0, 0.247]}>
        <planeGeometry args={[0.21, 0.26]} />
      </mesh>
      <mesh material={MAT.gold} position={[0.15, 0.04, 0.2]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.025, 0.025, 0.04, 12]} />
      </mesh>
    </group>
  );
}

function Band() {
  return (
    <group>
      <mesh material={leafRubber} scale={[0.7, 1.3, 1]}>
        <torusGeometry args={[0.2, 0.038, 10, 32]} />
      </mesh>
      <mesh material={MAT.black} position={[0, 0, 0.19]}>
        <capsuleGeometry args={[0.055, 0.2, 6, 12]} />
      </mesh>
      <mesh material={screenGlow} position={[0, 0, 0.247]}>
        <planeGeometry args={[0.06, 0.2]} />
      </mesh>
    </group>
  );
}

function Earbuds() {
  return (
    <group>
      <mesh material={MAT.white} position={[0, -0.12, 0]} rotation={[0, 0, Math.PI / 2]}>
        <capsuleGeometry args={[0.13, 0.2, 8, 16]} />
      </mesh>
      <mesh material={goldGlow} position={[0, -0.12, 0.132]}>
        <circleGeometry args={[0.012, 10]} />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 0.13, 0.2, 0]} rotation={[0, 0, s * -0.25]}>
          <mesh material={MAT.white}>
            <sphereGeometry args={[0.07, 16, 12]} />
          </mesh>
          <mesh material={MAT.white} position={[0, -0.11, 0]}>
            <cylinderGeometry args={[0.022, 0.022, 0.16, 10]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Headphones() {
  return (
    <group>
      <mesh material={MAT.black} position={[0, 0.02, 0]}>
        <torusGeometry args={[0.27, 0.03, 10, 28, Math.PI]} />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 0.27, -0.06, 0]}>
          <mesh material={MAT.black} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.14, 0.14, 0.1, 24]} />
          </mesh>
          <mesh material={MAT.gold} rotation={[0, 0, Math.PI / 2]} position={[s * 0.052, 0, 0]}>
            <cylinderGeometry args={[0.09, 0.09, 0.012, 24]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Speaker() {
  return (
    <group>
      <mesh material={fabric}>
        <cylinderGeometry args={[0.17, 0.17, 0.5, 28]} />
      </mesh>
      {[-0.26, 0.26].map((y) => (
        <mesh key={y} material={MAT.gold} position={[0, y, 0]}>
          <cylinderGeometry args={[0.175, 0.175, 0.03, 28]} />
        </mesh>
      ))}
      <mesh material={screenGlow} position={[0, 0.02, 0]}>
        <torusGeometry args={[0.172, 0.006, 6, 40]} />
      </mesh>
    </group>
  );
}

function SelfieStick() {
  return (
    <group rotation={[0, 0, -0.5]}>
      <mesh material={MAT.chrome} position={[0, -0.1, 0]}>
        <cylinderGeometry args={[0.014, 0.018, 0.75, 10]} />
      </mesh>
      <mesh material={rubber} position={[0, -0.42, 0]}>
        <cylinderGeometry args={[0.03, 0.03, 0.2, 12]} />
      </mesh>
      <group position={[0, 0.32, 0]} rotation={[0, 0, 0.5]}>
        <mesh material={MAT.black}>
          <boxGeometry args={[0.26, 0.05, 0.05]} />
        </mesh>
        <PhoneModel color="#5aa5ee" scale={0.26} position={[0, 0.02, 0.05]} rotation={[0, 0, Math.PI / 2]} />
      </group>
    </group>
  );
}

function Tripod() {
  return (
    <group>
      {[0, 1, 2].map((i) => {
        const a = (i / 3) * Math.PI * 2;
        return (
          <mesh
            key={i}
            material={MAT.black}
            position={[Math.cos(a) * 0.12, -0.16, Math.sin(a) * 0.12]}
            rotation={[Math.sin(a) * 0.42, 0, -Math.cos(a) * 0.42]}
          >
            <cylinderGeometry args={[0.014, 0.018, 0.55, 8]} />
          </mesh>
        );
      })}
      <mesh material={MAT.chrome} position={[0, 0.14, 0]}>
        <cylinderGeometry args={[0.016, 0.016, 0.2, 8]} />
      </mesh>
      <mesh material={MAT.black} position={[0, 0.26, 0]}>
        <boxGeometry args={[0.16, 0.05, 0.06]} />
      </mesh>
      <PhoneModel color="#27b08e" scale={0.2} position={[0, 0.3, 0.04]} rotation={[0, 0, Math.PI / 2]} />
    </group>
  );
}

function RingLight() {
  return (
    <group>
      <mesh material={warmGlow} position={[0, 0.12, 0]}>
        <torusGeometry args={[0.24, 0.032, 10, 40]} />
      </mesh>
      <mesh material={MAT.black} position={[0, -0.2, 0]}>
        <cylinderGeometry args={[0.014, 0.014, 0.36, 8]} />
      </mesh>
      <mesh material={MAT.black} position={[0, -0.38, 0]}>
        <cylinderGeometry args={[0.14, 0.16, 0.03, 20]} />
      </mesh>
    </group>
  );
}

function Gamepad() {
  return (
    <group rotation={[0.5, 0, 0]}>
      <mesh material={MAT.black}>
        <boxGeometry args={[0.46, 0.22, 0.09]} />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh material={MAT.black} position={[s * 0.24, -0.06, 0]}>
            <sphereGeometry args={[0.12, 16, 12]} />
          </mesh>
          <mesh material={rubber} position={[s * 0.1, -0.02, 0.06]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.04, 0.04, 0.04, 14]} />
          </mesh>
        </group>
      ))}
      <mesh material={goldGlow} position={[0.19, 0.05, 0.05]}>
        <sphereGeometry args={[0.022, 10, 8]} />
      </mesh>
      <mesh material={screenGlow} position={[0.24, 0.0, 0.05]}>
        <sphereGeometry args={[0.022, 10, 8]} />
      </mesh>
      <mesh material={warmGlow} position={[0, 0.06, 0.047]}>
        <boxGeometry args={[0.1, 0.012, 0.004]} />
      </mesh>
    </group>
  );
}

function Mic() {
  return (
    <group>
      <mesh material={fabric} position={[0, 0.22, 0]}>
        <capsuleGeometry args={[0.085, 0.14, 8, 16]} />
      </mesh>
      <mesh material={MAT.gold} position={[0, 0.1, 0]}>
        <cylinderGeometry args={[0.088, 0.088, 0.025, 20]} />
      </mesh>
      <mesh material={MAT.chrome} position={[0, -0.12, 0]}>
        <cylinderGeometry args={[0.03, 0.03, 0.42, 12]} />
      </mesh>
      <mesh material={MAT.black} position={[0, -0.35, 0]}>
        <cylinderGeometry args={[0.15, 0.17, 0.04, 20]} />
      </mesh>
    </group>
  );
}

function Portable() {
  return (
    <group>
      <mesh material={MAT.white} rotation={[0, 0, Math.PI / 2]}>
        <capsuleGeometry args={[0.11, 0.28, 8, 16]} />
      </mesh>
      <mesh material={screenGlow} position={[0, 0, 0.112]}>
        <boxGeometry args={[0.22, 0.016, 0.004]} />
      </mesh>
      <mesh material={MAT.gold} position={[0.3, 0, 0]}>
        <torusGeometry args={[0.06, 0.012, 8, 20]} />
      </mesh>
    </group>
  );
}

const PROPS: Record<string, () => ReactNode> = {
  watch: Watch,
  band: Band,
  earbuds: Earbuds,
  headphones: Headphones,
  speaker: Speaker,
  selfie: SelfieStick,
  tripod: Tripod,
  ringlight: RingLight,
  gamepad: Gamepad,
  mic: Mic,
  portable: Portable,
};

export function GadgetProp({ type }: { type: string }) {
  const Comp = PROPS[type] ?? Portable;
  return <Comp />;
}
