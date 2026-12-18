"use client";

import { Suspense } from "react";
import { Canvas } from "@react-three/fiber";
import { PerformanceMonitor } from "@react-three/drei";
import type { BrandStyle } from "@/lib/brands";
import { dprFor, useQuality } from "@/lib/stores/quality";
import { useFontsReady } from "../common/useFontsReady";
import { HeroScene } from "./HeroScene";

type Props = {
  /** pause rendering while the hero is scrolled out of view */
  active: boolean;
  onSelectBrand: (brand: BrandStyle) => void;
};

export default function HeroCanvas({ active, onSelectBrand }: Props) {
  const quality = useQuality((s) => s.quality);
  const reducedMotion = useQuality((s) => s.reducedMotion);
  const stepDown = useQuality((s) => s.stepDown);
  const fontsReady = useFontsReady();

  return (
    <Canvas
      dpr={dprFor(quality)}
      frameloop={active ? "always" : "never"}
      camera={{ fov: 35, near: 0.1, far: 150, position: [0, 1.4, 12] }}
      gl={{ antialias: true, alpha: false, stencil: false, powerPreference: "high-performance" }}
      style={{ touchAction: "pan-y" }}
    >
      <PerformanceMonitor onDecline={stepDown} flipflops={2} />
      <Suspense fallback={null}>
        {fontsReady && <HeroScene quality={quality} reducedMotion={reducedMotion} onSelectBrand={onSelectBrand} />}
      </Suspense>
    </Canvas>
  );
}
