"use client";

import { useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { BRANDS, type BrandStyle } from "@/lib/brands";
import { PhoneModel } from "../PhoneModel";
import { plaqueTexture } from "../textures";
import { damp, easeOutCubic, roundedRectShape, setCursor } from "../common/utils";
import { heroState, useHeroUI } from "./heroState";

/**
 * The rainbow of brand phones held up by the ambassador — seven per side,
 * rising from his open palms to his shoulders, like the shop's promo artwork
 * but in real depth: the inner phones sit behind him and the outer ones come
 * forward over his hands.
 */
const LEFT = BRANDS.slice(0, 7).reverse(); // index 0 = nearest his head
const RIGHT = BRANDS.slice(7);

let plaqueGeo: THREE.ExtrudeGeometry | null = null;
function plaqueGeometry() {
  if (!plaqueGeo) {
    plaqueGeo = new THREE.ExtrudeGeometry(roundedRectShape(0.98, 0.6125, 0.13), {
      depth: 0.15,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 2,
      curveSegments: 6,
    });
    plaqueGeo.translate(0, 0, -0.075);
  }
  return plaqueGeo;
}
const faceGeo = new THREE.PlaneGeometry(1.0, 0.625);
const hitGeo = new THREE.BoxGeometry(1.05, 2.2, 0.4);
const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });

type TileProps = {
  brand: BrandStyle;
  side: -1 | 1;
  index: number;
  onSelect: (brand: BrandStyle) => void;
};

function Tile({ brand, side, index, onSelect }: TileProps) {
  const ref = useRef<THREE.Group>(null!);
  const hover = useRef(0);
  const [hovered, setHovered] = useState(false);
  const setHoveredBrand = useHeroUI((s) => s.setHoveredBrand);

  const faceMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: plaqueTexture({ text: brand.label, bg: brand.plaque, fg: brand.plaqueText, face: brand.face }),
        transparent: true,
        toneMapped: false,
      }),
    [brand],
  );
  const blockMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: brand.plaque, metalness: 0.35, roughness: 0.38 }),
    [brand],
  );

  const t = index / 6;
  const seed = index * 1.73 + (side > 0 ? 3.1 : 0);
  const order = side < 0 ? 6 - index : 7 + index;

  useFrame((state, dt) => {
    const g = ref.current;
    if (!g) return;
    const time = state.clock.elapsedTime;
    const aspect = state.size.width / state.size.height;
    const tall = THREE.MathUtils.clamp((1.15 - aspect) / 0.65, 0, 1);
    const L = THREE.MathUtils.lerp;

    // A rainbow that rises from his open palms to his shoulders, as in the promo
    // artwork: the inner phones stand just above the shoulders beside his head
    // (his hair reaches |x| 0.56, the shoulder line is at y 1.4), the outer ones
    // over his hands. Tall screens lift the head end a little and enlarge the phones.
    const u = 1 - t;
    let x = side * (1.06 + 3.4 * t);
    let y = L(1.3 + 0.85 * Math.pow(u, 1.5), 1.35 + 1.5 * Math.pow(u, 1.35), tall);
    const z = -0.9 + 1.5 * t;
    const size = L(0.61, 0.72, tall);

    const intro = easeOutCubic((time - 0.35 - order * 0.06) / 0.85);
    const spread = 1 + heroState.scroll * 0.3 + heroState.enter * 1.7;
    x *= spread;
    y += heroState.scroll * 0.9 * (1 - t) + heroState.enter * 1.4;
    y += Math.sin(time * 0.9 + seed) * 0.055;

    hover.current += ((hovered ? 1 : 0) - hover.current) * damp(10, dt);
    const h = hover.current;

    g.position.set(x, y - (1 - intro) * 1.4, z - (1 - intro) * 6 + h * 0.4);
    g.rotation.set(
      Math.sin(time * 0.7 + seed) * 0.04 - h * 0.08,
      -side * (0.14 + 0.26 * t) * (1 - h * 0.75),
      -side * (0.08 + 0.3 * t) * (1 - h * 0.35) + Math.sin(time * 0.6 + seed) * 0.02,
    );
    g.scale.setScalar(Math.max(0.0001, size * intro * (1 + h * 0.14)));
  });

  return (
    <group
      ref={ref}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        setHoveredBrand(brand.slug);
        setCursor(true);
      }}
      onPointerOut={() => {
        setHovered(false);
        setHoveredBrand(null);
        setCursor(false);
      }}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(brand);
      }}
    >
      <PhoneModel color={brand.phone} rotation={[0, Math.PI, 0]} position={[0, 0.52, -0.06]} />
      <group position={[0, -0.26, 0.09]}>
        <mesh geometry={plaqueGeometry()} material={blockMat} />
        <mesh geometry={faceGeo} material={faceMat} position={[0, 0, 0.098]} />
      </group>
      <mesh geometry={hitGeo} material={hitMat} position={[0, 0.2, 0]} />
    </group>
  );
}

export function BrandArc({ onSelect }: { onSelect: (brand: BrandStyle) => void }) {
  return (
    <group>
      {LEFT.map((b, i) => (
        <Tile key={b.slug} brand={b} side={-1} index={i} onSelect={onSelect} />
      ))}
      {RIGHT.map((b, i) => (
        <Tile key={b.slug} brand={b} side={1} index={i} onSelect={onSelect} />
      ))}
    </group>
  );
}
