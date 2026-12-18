"use client";

import { useEffect } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { DEPARTMENTS, type Department } from "@/lib/departments";
import type { Quality } from "@/lib/stores/quality";
import { useShowroom } from "@/lib/stores/showroom";
import { StudioLights } from "../common/StudioLights";
import { AccessoriesBay, GadgetBay, MobileBay, OffersBay, RepairBay } from "./bays";
import { ShowroomCameraRig } from "./CameraRig";
import { Hall } from "./Hall";
import { BayShell } from "./parts";

function Bay({ dept }: { dept: Department }) {
  switch (dept.id) {
    case "mobiles":
      return <MobileBay dept={dept} />;
    case "accessories":
      return <AccessoriesBay dept={dept} />;
    case "gadgets":
      return <GadgetBay dept={dept} />;
    case "repairs":
      return <RepairBay dept={dept} />;
    case "offers":
      return <OffersBay dept={dept} />;
  }
}

export function ShowroomScene({ quality, reducedMotion }: { quality: Quality; reducedMotion: boolean }) {
  const scene = useThree((s) => s.scene);
  const setReady = useShowroom((s) => s.setReady);

  useEffect(() => {
    scene.fog = new THREE.Fog("#050807", 22, 58);
    const id = requestAnimationFrame(() => setReady(true));
    return () => {
      cancelAnimationFrame(id);
      scene.fog = null;
    };
  }, [scene, setReady]);

  return (
    <>
      <color attach="background" args={["#040605"]} />
      <ShowroomCameraRig reducedMotion={reducedMotion} />
      <StudioLights quality={quality} />
      <Hall quality={quality} />
      {DEPARTMENTS.map((d) => (
        <BayShell key={d.id} dept={d} lights={quality !== "low"}>
          <Bay dept={d} />
        </BayShell>
      ))}
    </>
  );
}
