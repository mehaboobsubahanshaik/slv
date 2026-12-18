"use client";

import { Suspense } from "react";
import { Canvas } from "@react-three/fiber";
import { PerformanceMonitor } from "@react-three/drei";
import { dprFor, useQuality } from "@/lib/stores/quality";
import { useShowroom } from "@/lib/stores/showroom";
import { useFontsReady } from "../common/useFontsReady";
import { SHOWROOM_FOV } from "./CameraRig";
import { gesture } from "./interaction";
import { ShowroomScene } from "./ShowroomScene";

export default function ShowroomCanvas() {
  const quality = useQuality((s) => s.quality);
  const reducedMotion = useQuality((s) => s.reducedMotion);
  const stepDown = useQuality((s) => s.stepDown);
  const fontsReady = useFontsReady();

  return (
    <Canvas
      dpr={dprFor(quality)}
      camera={{ fov: SHOWROOM_FOV, near: 0.1, far: 140, position: [0, 2.6, 30] }}
      gl={{ antialias: true, alpha: false, stencil: false, powerPreference: "high-performance" }}
      style={{ touchAction: "none" }}
      onPointerMissed={() => {
        // a tap on empty space steps back out of a shelf close-up
        if (gesture.moved) return;
        const s = useShowroom.getState();
        if (s.section) s.back();
      }}
    >
      <PerformanceMonitor onDecline={stepDown} flipflops={2} />
      <Suspense fallback={null}>
        {fontsReady && <ShowroomScene quality={quality} reducedMotion={reducedMotion} />}
      </Suspense>
    </Canvas>
  );
}
