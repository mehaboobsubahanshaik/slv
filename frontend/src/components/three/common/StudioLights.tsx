"use client";

import { Environment, Lightformer } from "@react-three/drei";
import type { Quality } from "@/lib/stores/quality";

/**
 * Lighting shared by both scenes. Reflections come from a tiny procedural
 * environment (a few light panels rendered once) rather than a downloaded HDRI.
 */
export function StudioLights({ quality }: { quality: Quality }) {
  return (
    <>
      <ambientLight intensity={0.55} color="#fff4dc" />
      <hemisphereLight args={["#fff1cf", "#0b2a1c", 0.7]} />
      <directionalLight position={[4, 8, 6]} intensity={1.5} color="#fff2d0" />
      <directionalLight position={[-6, 4, 3]} intensity={0.55} color="#8fe9c0" />
      {quality !== "low" && (
        <Environment resolution={quality === "high" ? 128 : 64} frames={1}>
          <color attach="background" args={["#060707"]} />
          <Lightformer form="rect" intensity={3.2} color="#ffe6ad" position={[0, 6, -2]} scale={[12, 4, 1]} rotation-x={Math.PI / 2} />
          <Lightformer form="rect" intensity={2.2} color="#ffffff" position={[-7, 2.5, 4]} scale={[4, 7, 1]} rotation-y={Math.PI / 2.6} />
          <Lightformer form="rect" intensity={1.6} color="#52dba0" position={[7, 2, 3]} scale={[4, 6, 1]} rotation-y={-Math.PI / 2.6} />
          <Lightformer form="ring" intensity={2.5} color="#f6d584" position={[0, 2, 9]} scale={5} />
        </Environment>
      )}
    </>
  );
}
