"use client";

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { BAY_RADIUS } from "@/lib/departments";
import type { Quality } from "@/lib/stores/quality";
import { Particles } from "../common/Particles";
import { backdropTexture, floorTexture, signTexture } from "../textures";
import { MAT, glowMat } from "./parts";

const GOLD = "#e2b857";

/** Round hall: polished floor, dark dome, pillars between the bays and the entrance arch. */
export function Hall({ quality }: { quality: Quality }) {
  const ringA = useRef<THREE.Mesh>(null!);
  const ringB = useRef<THREE.Mesh>(null!);
  const emblem = useRef<THREE.Group>(null!);

  const floorMat = useMemo(
    () => new THREE.MeshStandardMaterial({ map: floorTexture(), metalness: 0.75, roughness: 0.26, color: "#cfcfcf" }),
    [],
  );
  const domeMat = useMemo(
    () => new THREE.MeshBasicMaterial({ map: backdropTexture(), side: THREE.BackSide, fog: false, toneMapped: false }),
    [],
  );
  const archSign = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: signTexture({ title: "SLV Mobiles", subtitle: "Sales & Services", accent: GOLD }),
        transparent: true,
        depthWrite: false,
        toneMapped: false,
        side: THREE.DoubleSide,
      }),
    [],
  );
  const gold = glowMat(GOLD);
  const leaf = glowMat("#2fb97c");

  // pillars stand between neighbouring bays and at the far ends of the fan
  const pillars = useMemo(() => [-112.5, -67.5, -22.5, 22.5, 67.5, 112.5].map((d) => THREE.MathUtils.degToRad(d)), []);

  useFrame((state, dt) => {
    if (ringA.current) ringA.current.rotation.z += dt * 0.05;
    if (ringB.current) ringB.current.rotation.z -= dt * 0.035;
    if (emblem.current) {
      emblem.current.rotation.y += dt * 0.4;
      emblem.current.position.y = 0.55 + Math.sin(state.clock.elapsedTime * 0.8) * 0.05;
    }
  });

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} material={floorMat}>
        <circleGeometry args={[30, 72]} />
      </mesh>
      <mesh position={[0, 9, 0]} material={domeMat}>
        <cylinderGeometry args={[34, 34, 30, 48, 1, true]} />
      </mesh>

      {/* ceiling light rings */}
      <mesh ref={ringA} position={[0, 8.2, 0]} rotation={[Math.PI / 2, 0, 0]} material={gold}>
        <torusGeometry args={[6.2, 0.045, 8, 96, Math.PI * 1.7]} />
      </mesh>
      <mesh ref={ringB} position={[0, 8.9, 0]} rotation={[Math.PI / 2, 0, 0]} material={leaf}>
        <torusGeometry args={[10.5, 0.03, 8, 120, Math.PI * 1.5]} />
      </mesh>

      {/* hub: floor ring and a small turning SLV diamond */}
      <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} material={gold}>
        <ringGeometry args={[2.35, 2.4, 96]} />
      </mesh>
      <group ref={emblem} position={[0, 0.55, 0]}>
        <mesh rotation={[0, 0, Math.PI / 4]} material={MAT.gold}>
          <torusGeometry args={[0.34, 0.03, 4, 4]} />
        </mesh>
      </group>

      {pillars.map((a, i) => (
        <group key={i} position={[Math.sin(a) * (BAY_RADIUS + 0.9), 0, -Math.cos(a) * (BAY_RADIUS + 0.9)]}>
          <mesh position={[0, 3.6, 0]} material={MAT.darkMetal}>
            <cylinderGeometry args={[0.24, 0.3, 7.2, 20]} />
          </mesh>
          <mesh position={[0, 0.5, 0]} material={MAT.gold}>
            <cylinderGeometry args={[0.33, 0.33, 0.1, 20]} />
          </mesh>
          <mesh position={[0, 6.6, 0]} material={MAT.gold}>
            <cylinderGeometry args={[0.28, 0.28, 0.1, 20]} />
          </mesh>
        </group>
      ))}

      {/* entrance arch the camera glides through on arrival */}
      <group position={[0, 0, 17]}>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 3.4, 3, 0]} material={MAT.darkMetal}>
            <boxGeometry args={[0.5, 6, 0.5]} />
          </mesh>
        ))}
        <mesh position={[0, 6.2, 0]} material={MAT.darkMetal}>
          <boxGeometry args={[7.9, 0.9, 0.5]} />
        </mesh>
        <mesh position={[0, 5.72, 0]} material={gold}>
          <boxGeometry args={[7.3, 0.04, 0.54]} />
        </mesh>
        <mesh position={[0, 7.25, 0]} material={archSign}>
          <planeGeometry args={[5.4, 1.125]} />
        </mesh>
      </group>

      <Particles
        count={quality === "low" ? 90 : quality === "medium" ? 200 : 340}
        box={[18, 4.5, 18]}
        center={[0, 4.2, -2]}
        size={quality === "low" ? 0.12 : 0.09}
        speed={0.09}
        seed={23}
      />
    </group>
  );
}
