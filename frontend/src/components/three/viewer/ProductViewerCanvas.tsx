"use client";

import { Suspense, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { ContactShadows, OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { dprFor, useQuality } from "@/lib/stores/quality";
import { StudioLights } from "../common/StudioLights";
import { PhoneModel } from "../PhoneModel";
import { GadgetProp } from "../showroom/GadgetProps";

function Turntable({ children, spin }: { children: React.ReactNode; spin: boolean }) {
  const ref = useRef<THREE.Group>(null!);
  useFrame((state, dt) => {
    if (!ref.current) return;
    if (spin) ref.current.rotation.y += dt * 0.35;
    ref.current.position.y = Math.sin(state.clock.elapsedTime * 0.9) * 0.03;
  });
  return <group ref={ref}>{children}</group>;
}

/**
 * Drag-to-rotate viewer with an illustrative model: a generic phone in the
 * brand's colour, or a generic gadget shape. It is not a scan of the product.
 */
export default function ProductViewerCanvas({ kind, color, prop }: { kind: "phone" | "gadget"; color: string; prop?: string }) {
  const quality = useQuality((s) => s.quality);
  const reducedMotion = useQuality((s) => s.reducedMotion);
  return (
    <Canvas
      dpr={dprFor(quality)}
      camera={{ fov: 32, near: 0.1, far: 50, position: [0, 0.25, 4.4] }}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      style={{ touchAction: "pan-y" }}
    >
      <Suspense fallback={null}>
        <StudioLights quality={quality} />
        <Turntable spin={!reducedMotion}>
          {kind === "phone" ? (
            <PhoneModel color={color} scale={1.12} rotation={[0, Math.PI * 0.82, 0]} />
          ) : (
            <group scale={2.6} position={[0, -0.25, 0]}>
              <GadgetProp type={prop ?? "portable"} />
            </group>
          )}
        </Turntable>
        {quality !== "low" && <ContactShadows position={[0, -1.15, 0]} opacity={0.5} scale={6} blur={2.6} far={2.4} />}
        <OrbitControls enablePan={false} enableZoom={false} minPolarAngle={Math.PI * 0.3} maxPolarAngle={Math.PI * 0.62} />
      </Suspense>
    </Canvas>
  );
}
