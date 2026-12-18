"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useTexture } from "@react-three/drei";
import * as THREE from "three";
import type { BrandStyle } from "@/lib/brands";
import type { Quality } from "@/lib/stores/quality";
import { StudioLights } from "../common/StudioLights";
import { damp, easeInOutCubic } from "../common/utils";
import { BrandArc } from "./BrandArc";
import { HeroBackdrop } from "./HeroBackdrop";
import { heroState, useHeroUI } from "./heroState";

/* Source artwork is 1516×516 (ambassador) and 1342×269 (badge), cut from the
   same promo image — one shared pixel scale keeps their original alignment. */
const MAN_H = 3;
const PX = MAN_H / 516;
const MAN_W = 1516 * PX;
const BADGE_W = 1342 * PX;
const BADGE_H = 269 * PX;
const FOV = 35;

function Ambassador({ reducedMotion }: { reducedMotion: boolean }) {
  const ref = useRef<THREE.Mesh>(null!);
  const tex = useTexture("/images/ambassador.webp");
  const mat = useMemo(() => {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false });
  }, [tex]);

  useFrame((state) => {
    const m = ref.current;
    if (!m) return;
    const t = state.clock.elapsedTime;
    const intro = THREE.MathUtils.smoothstep(t, 0.05, 0.9);
    const breathe = reducedMotion ? 0 : Math.sin(t * 1.25);
    m.scale.set(1 + heroState.scroll * 0.04, 1 + breathe * 0.006 + heroState.scroll * 0.04, 1);
    m.position.y = MAN_H / 2 + breathe * 0.012 - (1 - intro) * 0.35;
    m.rotation.y = state.pointer.x * 0.05;
    m.rotation.z = reducedMotion ? 0 : Math.sin(t * 0.6) * 0.004;
    mat.opacity = intro * THREE.MathUtils.clamp(1 - heroState.enter * 2.2, 0, 1);
  });

  return (
    <mesh ref={ref} material={mat} position={[0.093, MAN_H / 2, 0]} renderOrder={5}>
      <planeGeometry args={[MAN_W, MAN_H]} />
    </mesh>
  );
}

function Badge() {
  const ref = useRef<THREE.Mesh>(null!);
  const tex = useTexture("/images/slv-badge.webp");
  const mat = useMemo(() => {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false });
  }, [tex]);

  useFrame((state) => {
    const m = ref.current;
    if (!m) return;
    const t = state.clock.elapsedTime;
    const p = THREE.MathUtils.clamp((t - 0.55) / 0.7, 0, 1);
    // gentle overshoot as the badge lands
    const pop = 1 + Math.sin(p * Math.PI) * 0.06;
    m.scale.setScalar(Math.max(0.0001, (0.7 + 0.3 * easeInOutCubic(p)) * pop));
    m.position.y = -0.759 - heroState.enter * 3;
    m.rotation.y = state.pointer.x * 0.07;
    m.rotation.x = -state.pointer.y * 0.04;
    mat.opacity = p * THREE.MathUtils.clamp(1 - heroState.enter * 2.5, 0, 1);
  });

  return (
    <mesh ref={ref} material={mat} position={[-0.047, -0.759, 0.35]} renderOrder={6}>
      <planeGeometry args={[BADGE_W, BADGE_H]} />
    </mesh>
  );
}

/**
 * Frames the whole composition for any aspect ratio (wide desktop through tall
 * phone), then layers pointer parallax, the scroll push-in and the fly-through
 * used when entering the showroom.
 */
function CameraRig({ reducedMotion }: { reducedMotion: boolean }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const look = useRef(new THREE.Vector3(0, 1, 0));
  const sway = useRef(new THREE.Vector2());

  useFrame((state, dt) => {
    const aspect = state.size.width / state.size.height;
    const tall = THREE.MathUtils.clamp((1.15 - aspect) / 0.65, 0, 1);
    const L = THREE.MathUtils.lerp;
    // from the bottom of the badge (-1.55) to the top of the phones / his head
    const compH = L(4.7, 5.45, tall);
    const compW = 9.95;
    // keep the artwork clear of the header and the headline block
    const H = state.size.height;
    const avail = THREE.MathUtils.clamp(1 - (heroState.insetTop + heroState.insetBottom) / H, 0.3, 1);
    const visH = Math.max(compH / (avail * 0.96), compW / (0.97 * aspect));
    const dist = visH / (2 * Math.tan(THREE.MathUtils.degToRad(FOV / 2)));
    const centreY = L(0.8, 1.175, tall);
    const frac = (heroState.insetTop + (H - heroState.insetBottom)) / 2 / H; // centre of the free area
    const lookY = centreY - (0.5 - frac) * visH;

    const s = heroState.scroll;
    const e = easeInOutCubic(heroState.enter);
    const t = state.clock.elapsedTime;

    // pointer parallax on desktop, a slow drift on touch screens
    const px = reducedMotion ? 0 : state.pointer.x * 0.75 + Math.sin(t * 0.22) * 0.22;
    const py = reducedMotion ? 0 : state.pointer.y * 0.3 + Math.cos(t * 0.18) * 0.08;
    sway.current.x += (px - sway.current.x) * damp(2.2, dt);
    sway.current.y += (py - sway.current.y) * damp(2.2, dt);

    const z = L(L(dist, dist * 0.62, s), -9, e);
    const y = L(lookY + 0.35 + s * 1.5, 1.9, e) + sway.current.y;
    camera.position.set(sway.current.x * (1 - e), y, z);
    look.current.set(0, L(lookY + s * 0.9, 1.9, e), L(0, -30, e));
    camera.lookAt(look.current);
    if (camera.fov !== FOV) {
      camera.fov = FOV;
      camera.updateProjectionMatrix();
    }
  });
  return null;
}

type Props = {
  quality: Quality;
  reducedMotion: boolean;
  onSelectBrand: (brand: BrandStyle) => void;
};

export function HeroScene({ quality, reducedMotion, onSelectBrand }: Props) {
  const setReady = useHeroUI((s) => s.setReady);
  const scene = useThree((s) => s.scene);

  useEffect(() => {
    scene.fog = new THREE.Fog("#040605", 14, 46);
    // textures have resolved by the time this component mounts (Suspense)
    const id = requestAnimationFrame(() => setReady(true));
    return () => {
      cancelAnimationFrame(id);
      scene.fog = null;
    };
  }, [scene, setReady]);

  return (
    <>
      <color attach="background" args={["#040605"]} />
      <CameraRig reducedMotion={reducedMotion} />
      <StudioLights quality={quality} />
      <HeroBackdrop quality={quality} />
      <BrandArc onSelect={onSelectBrand} />
      <Ambassador reducedMotion={reducedMotion} />
      <Badge />
    </>
  );
}
