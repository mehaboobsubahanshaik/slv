"use client";

import { useMemo, useRef, type ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { brandBySlug } from "@/lib/brands";
import { BAY_WIDTH, SHELF_COLS, SHELF_ROWS, sectionById, type Department, type Section } from "@/lib/departments";
import { useShowroom } from "@/lib/stores/showroom";
import { PhoneModel } from "../PhoneModel";
import { damp, mulberry32 } from "../common/utils";
import { glowTexture, labelTexture, signTexture } from "../textures";
import { GadgetProp } from "./GadgetProps";
import { useSectionTarget } from "./interaction";
import { GEO, HitBox, MAT, Pedestal, glowMat } from "./parts";

/* ==========================================================================
   Kiosk — a pedestal with something floating above it. Used by Mobile World
   (a handset), Gadget World (a gadget) and the Offers stage.
   ========================================================================== */
function Kiosk({
  dept,
  section,
  index,
  children,
}: {
  dept: Department;
  section: Section;
  index: number;
  children: ReactNode;
}) {
  const { hovered, selected, handlers } = useSectionTarget(dept, section);
  const float = useRef<THREE.Group>(null!);
  useFrame((state, dt) => {
    const g = float.current;
    if (!g) return;
    // a front-row display steps aside while the kiosk right behind it is being viewed
    const st = useShowroom.getState();
    const focus = st.dept === dept.id && st.section && st.section !== section.id ? sectionById(dept, st.section) : undefined;
    const inTheWay = Boolean(focus && section.pos[2] > focus.pos[2] + 0.5 && Math.abs(section.pos[0] - focus.pos[0]) < 1.7);
    const lift = selected ? 0.26 : hovered ? 0.12 : 0;
    const y = 1.62 + lift + Math.sin(state.clock.elapsedTime * 1.1 + index * 1.3) * 0.04;
    g.position.y += (y - g.position.y) * damp(6, dt);
    g.rotation.y += dt * (selected ? 1.2 : hovered ? 0.8 : 0.4);
    const s = g.scale.x + ((inTheWay ? 0.001 : selected ? 1.18 : hovered ? 1.1 : 1) - g.scale.x) * damp(8, dt);
    g.scale.setScalar(s);
    g.visible = s > 0.02;
  });
  return (
    <group position={section.pos} {...handlers}>
      <Pedestal label={section.label} accent={dept.accent} hovered={hovered} selected={selected} />
      <group ref={float} position={[0, 1.62, 0]} rotation={[0, index * 0.9, 0]}>
        {children}
      </group>
      <HitBox size={[1.0, 2.7, 1.0]} position={[0, 1.3, 0]} />
    </group>
  );
}

/** Raised step that lifts the back row of kiosks into view. */
function BackStep() {
  return (
    <>
      <mesh geometry={GEO.unitBox} material={MAT.platform} scale={[BAY_WIDTH, 0.42, 1.7]} position={[0, 0.21, 1.15]} />
      <mesh geometry={GEO.unitBox} material={MAT.gold} scale={[BAY_WIDTH, 0.025, 0.04]} position={[0, 0.425, 1.98]} />
    </>
  );
}

/* ==========================================================================
   MOBILE WORLD — one kiosk per phone brand.
   ========================================================================== */
export function MobileBay({ dept }: { dept: Department }) {
  return (
    <group>
      <BackStep />
      {dept.sections.map((s, i) => (
        <Kiosk key={s.id} dept={dept} section={s} index={i}>
          <PhoneModel color={brandBySlug(s.id)?.phone ?? "#888"} scale={0.6} />
        </Kiosk>
      ))}
    </group>
  );
}

/* ==========================================================================
   GADGET WORLD — one kiosk per gadget category.
   ========================================================================== */
export function GadgetBay({ dept }: { dept: Department }) {
  return (
    <group>
      <BackStep />
      {dept.sections.map((s, i) => (
        <Kiosk key={s.id} dept={dept} section={s} index={i}>
          <group scale={1.25}>
            <GadgetProp type={s.prop ?? "portable"} />
          </group>
        </Kiosk>
      ))}
    </group>
  );
}

/* ==========================================================================
   ACCESSORIES WORLD — a stocked shelf wall, like the one in the real shop.
   ========================================================================== */
type Stock = { count: number; size: [number, number, number]; palette: string[]; layout: "row" | "stack" | "grid" | "lean" };

const STOCK: Record<string, Stock> = {
  covers: { count: 7, size: [0.2, 0.42, 0.03], palette: ["#1d1f24", "#2f63cc", "#e0181f", "#f1f1ee", "#1fa56a", "#e2b857", "#7a6fc0"], layout: "lean" },
  glass: { count: 15, size: [0.3, 0.05, 0.44], palette: ["#f2c300", "#151515", "#f1f1ee", "#e0181f"], layout: "stack" },
  lens: { count: 12, size: [0.13, 0.13, 0.05], palette: ["#151515", "#c9ccd2", "#e2b857"], layout: "grid" },
  skins: { count: 7, size: [0.2, 0.44, 0.015], palette: ["#7a6fc0", "#27b08e", "#ff6a00", "#e0181f", "#2b5bff", "#f6e3a6", "#151515"], layout: "lean" },
  uv: { count: 12, size: [0.3, 0.05, 0.44], palette: ["#6d4bd1", "#f1f1ee", "#151515"], layout: "stack" },
  cables: { count: 6, size: [0.22, 0.4, 0.07], palette: ["#f1f1ee", "#e0181f", "#1fa56a", "#151515"], layout: "row" },
  adapters: { count: 8, size: [0.2, 0.2, 0.16], palette: ["#f1f1ee", "#151515", "#f1f1ee"], layout: "grid" },
  chargers: { count: 6, size: [0.22, 0.34, 0.12], palette: ["#f1f1ee", "#1fa56a", "#151515", "#f1f1ee"], layout: "row" },
  powerbanks: { count: 6, size: [0.22, 0.42, 0.07], palette: ["#151515", "#f1f1ee", "#2f63cc", "#e2b857"], layout: "row" },
  wireless: { count: 6, size: [0.26, 0.26, 0.05], palette: ["#151515", "#f1f1ee"], layout: "lean" },
  otg: { count: 12, size: [0.12, 0.16, 0.05], palette: ["#c9ccd2", "#151515", "#e0181f", "#2f63cc"], layout: "grid" },
};

const CELL_W = 1.95;
const BOARD_Y = -0.5;

/** All shelf products for the bay in a single instanced mesh. */
function ShelfStock({ sections }: { sections: Section[] }) {
  const mesh = useMemo(() => {
    const items: { m: THREE.Matrix4; c: THREE.Color }[] = [];
    const rnd = mulberry32(41);
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    for (const s of sections) {
      const st = STOCK[s.prop ?? "covers"] ?? STOCK.covers;
      const [w, h, d] = st.size;
      const [cx, cy] = s.pos;
      const usable = CELL_W - 0.3;
      for (let i = 0; i < st.count; i++) {
        const col = new THREE.Color(st.palette[i % st.palette.length]).multiplyScalar(0.75 + rnd() * 0.25);
        let x = cx,
          y = cy + BOARD_Y + 0.025 + h / 2,
          z = 0.34;
        e.set(0, 0, 0);
        if (st.layout === "row" || st.layout === "lean") {
          x = cx - usable / 2 + (usable / (st.count - 1)) * i;
          if (st.layout === "lean") e.set(-0.16, (rnd() - 0.5) * 0.2, 0);
          z = 0.26 + rnd() * 0.06;
        } else if (st.layout === "stack") {
          const stacks = 3;
          const per = Math.ceil(st.count / stacks);
          const sIdx = Math.floor(i / per);
          const level = i % per;
          x = cx - 0.6 + sIdx * 0.6;
          y = cy + BOARD_Y + 0.025 + h / 2 + level * (h + 0.004);
          e.set(0, (rnd() - 0.5) * 0.12, 0);
        } else {
          const cols = Math.ceil(st.count / 2);
          const r = Math.floor(i / cols);
          x = cx - usable / 2 + (usable / (cols - 1)) * (i % cols);
          y = cy + BOARD_Y + 0.025 + h / 2 + r * (h + 0.05);
          z = 0.2 + r * -0.02;
        }
        q.setFromEuler(e);
        items.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(w, h, d)), c: col });
      }
    }
    const inst = new THREE.InstancedMesh(
      GEO.unitBox,
      new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.15 }),
      items.length,
    );
    items.forEach((it, i) => {
      inst.setMatrixAt(i, it.m);
      inst.setColorAt(i, it.c);
    });
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    return inst;
  }, [sections]);
  return <primitive object={mesh} />;
}

function ShelfCell({ dept, section }: { dept: Department; section: Section }) {
  const { hovered, selected, handlers } = useSectionTarget(dept, section);
  const labelMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({ map: labelTexture({ text: section.label }), transparent: true, toneMapped: false }),
    [section.label],
  );
  const back = useMemo(
    () => new THREE.MeshStandardMaterial({ color: "#161b19", roughness: 0.8, metalness: 0.2, emissive: dept.accent, emissiveIntensity: 0 }),
    [dept.accent],
  );
  const strip = useRef<THREE.Mesh>(null!);
  useFrame((_, dt) => {
    const to = selected ? 0.3 : hovered ? 0.18 : 0.02;
    back.emissiveIntensity += (to - back.emissiveIntensity) * damp(8, dt);
    if (strip.current) {
      const s = strip.current.scale.y + ((selected ? 3 : hovered ? 2 : 1) - strip.current.scale.y) * damp(8, dt);
      strip.current.scale.y = s;
    }
  });
  const [x, y] = section.pos;
  return (
    <group {...handlers}>
      <mesh geometry={GEO.unitPlane} material={back} scale={[CELL_W, 1.14, 1]} position={[x, y + 0.05, 0.02]} />
      <mesh geometry={GEO.unitBox} material={MAT.wood} scale={[CELL_W, 0.05, 0.62]} position={[x, y + BOARD_Y, 0.33]} />
      <mesh
        ref={strip}
        geometry={GEO.unitBox}
        material={glowMat(dept.accent)}
        scale={[CELL_W - 0.1, 0.012, 0.012]}
        position={[x, y + 0.6, 0.05]}
      />
      <mesh geometry={GEO.unitPlane} material={labelMat} scale={[1.0, 0.25, 1]} position={[x, y + BOARD_Y - 0.165, 0.645]} />
      <HitBox size={[CELL_W, 1.2, 0.8]} position={[x, y, 0.4]} />
    </group>
  );
}

export function AccessoriesBay({ dept }: { dept: Department }) {
  const emblem = useRef<THREE.Group>(null!);
  useFrame((_, dt) => {
    if (emblem.current) emblem.current.rotation.y += dt * 0.6;
  });
  // the twelfth cell of the wall carries the SLV diamond
  const ex = SHELF_COLS[3],
    ey = SHELF_ROWS[2];
  return (
    <group>
      <ShelfStock sections={dept.sections} />
      {dept.sections.map((s) => (
        <ShelfCell key={s.id} dept={dept} section={s} />
      ))}
      <mesh geometry={GEO.unitBox} material={MAT.wood} scale={[CELL_W, 0.05, 0.62]} position={[ex, ey + BOARD_Y, 0.33]} />
      <group ref={emblem} position={[ex, ey + 0.02, 0.36]}>
        <mesh rotation={[0, 0, Math.PI / 4]} material={MAT.gold}>
          <torusGeometry args={[0.36, 0.035, 4, 4]} />
        </mesh>
        <mesh rotation={[0, 0, Math.PI / 4]} material={glowMat("#3fcf8e")}>
          <torusGeometry args={[0.2, 0.012, 4, 4]} />
        </mesh>
      </group>
      {/* counter in front of the wall, as in the shop */}
      <mesh geometry={GEO.unitBox} material={MAT.black} scale={[BAY_WIDTH - 1.2, 0.08, 0.9]} position={[0, 0.02, 3.2]} />
    </group>
  );
}

/* ==========================================================================
   REPAIR & SERVICES CENTRE — service board and a workbench with a phone
   opened up into its layers.
   ========================================================================== */
function ServicePlaque({ dept, section }: { dept: Department; section: Section }) {
  const { hovered, selected, handlers } = useSectionTarget(dept, section);
  const ref = useRef<THREE.Group>(null!);
  const mat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: labelTexture({ text: section.label, fg: "#eafff4", bg: "#0c1814", border: "rgba(63,207,142,0.75)" }),
        transparent: true,
        toneMapped: false,
      }),
    [section.label],
  );
  const halo = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: glowTexture(dept.accent),
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    [dept.accent],
  );
  useFrame((_, dt) => {
    if (!ref.current) return;
    const to = selected ? 1.1 : hovered ? 1.06 : 1;
    ref.current.scale.setScalar(ref.current.scale.x + (to - ref.current.scale.x) * damp(10, dt));
    halo.opacity += ((selected ? 0.7 : hovered ? 0.45 : 0) - halo.opacity) * damp(8, dt);
  });
  return (
    <group ref={ref} position={section.pos} {...handlers}>
      <mesh geometry={GEO.unitPlane} material={halo} scale={[3.6, 1.5, 1]} position={[0, 0, -0.05]} />
      <mesh geometry={GEO.unitBox} material={MAT.darkMetal} scale={[2.52, 0.66, 0.08]} position={[0, 0, -0.045]} />
      <mesh geometry={GEO.unitPlane} material={mat} scale={[2.46, 0.615, 1]} />
      <HitBox size={[2.6, 0.74, 0.3]} />
    </group>
  );
}

const boardGreen = new THREE.MeshStandardMaterial({ color: "#12693f", metalness: 0.3, roughness: 0.5 });
const batteryMat = new THREE.MeshStandardMaterial({ color: "#1b1c20", metalness: 0.4, roughness: 0.5 });
const glassMat = new THREE.MeshStandardMaterial({ color: "#0b1220", metalness: 0.9, roughness: 0.08, transparent: true, opacity: 0.85 });

function ExplodedPhone() {
  const layers = useRef<THREE.Group>(null!);
  useFrame((state) => {
    const g = layers.current;
    if (!g) return;
    const open = 0.55 + Math.sin(state.clock.elapsedTime * 0.7) * 0.45; // breathes open and shut
    g.children.forEach((child, i) => {
      child.position.z = (i - 2) * 0.16 * open;
    });
    g.rotation.y = -0.55 + Math.sin(state.clock.elapsedTime * 0.35) * 0.35;
  });
  return (
    <group position={[0, 1.56, 2.45]} rotation={[0.12, 0, 0]} scale={0.62}>
      <group ref={layers}>
        {/* back cover */}
        <mesh material={MAT.chrome}>
          <boxGeometry args={[0.72, 1.5, 0.02]} />
        </mesh>
        {/* battery */}
        <group>
          <mesh material={batteryMat} position={[0, -0.12, 0]}>
            <boxGeometry args={[0.5, 0.82, 0.035]} />
          </mesh>
          <mesh material={glowMat("#e2b857")} position={[0, -0.12, 0.019]}>
            <planeGeometry args={[0.3, 0.05]} />
          </mesh>
        </group>
        {/* logic board */}
        <group>
          <mesh material={boardGreen} position={[0, 0.5, 0]}>
            <boxGeometry args={[0.62, 0.36, 0.02]} />
          </mesh>
          <mesh material={MAT.black} position={[-0.14, 0.5, 0.016]}>
            <boxGeometry args={[0.16, 0.16, 0.012]} />
          </mesh>
          <mesh material={MAT.chrome} position={[0.16, 0.55, 0.016]}>
            <boxGeometry args={[0.2, 0.1, 0.012]} />
          </mesh>
          <mesh material={boardGreen} position={[0, -0.64, 0]}>
            <boxGeometry args={[0.58, 0.12, 0.02]} />
          </mesh>
        </group>
        {/* mid frame */}
        <mesh material={MAT.darkMetal}>
          <torusGeometry args={[0.62, 0.02, 4, 4]} />
        </mesh>
        {/* display */}
        <mesh material={glassMat}>
          <boxGeometry args={[0.7, 1.48, 0.015]} />
        </mesh>
      </group>
    </group>
  );
}

export function RepairBay({ dept }: { dept: Department }) {
  const lamp = glowMat("#eafff4");
  return (
    <group>
      {dept.sections.map((s) => (
        <ServicePlaque key={s.id} dept={dept} section={s} />
      ))}
      {/* workbench */}
      <mesh geometry={GEO.unitBox} material={MAT.wood} scale={[5.2, 0.09, 1.5]} position={[0, 0.98, 2.45]} />
      {[-2.4, 2.4].map((x) => (
        <mesh key={x} geometry={GEO.unitBox} material={MAT.darkMetal} scale={[0.1, 0.94, 1.3]} position={[x, 0.47, 2.45]} />
      ))}
      <mesh geometry={GEO.unitBox} material={boardGreen} scale={[1.6, 0.012, 1.0]} position={[0, 1.032, 2.45]} />
      {/* tools laid out on the bench */}
      <mesh material={MAT.gold} position={[-1.5, 1.06, 2.5]} rotation={[0, 0.4, Math.PI / 2]}>
        <cylinderGeometry args={[0.02, 0.02, 0.5, 8]} />
      </mesh>
      <mesh material={MAT.chrome} position={[-1.15, 1.05, 2.3]} rotation={[0, -0.3, Math.PI / 2]}>
        <cylinderGeometry args={[0.012, 0.004, 0.42, 8]} />
      </mesh>
      <mesh material={MAT.black} position={[1.45, 1.1, 2.4]}>
        <boxGeometry args={[0.5, 0.14, 0.34]} />
      </mesh>
      {/* magnifier ring lamp on an arm */}
      <group position={[1.9, 1.03, 2.05]}>
        <mesh material={MAT.darkMetal} position={[0, 0.36, 0]} rotation={[0, 0, 0.25]}>
          <cylinderGeometry args={[0.02, 0.02, 0.76, 8]} />
        </mesh>
        <mesh material={lamp} position={[-0.34, 0.76, 0.2]} rotation={[Math.PI / 2.4, 0, 0]}>
          <torusGeometry args={[0.2, 0.025, 8, 32]} />
        </mesh>
      </group>
      <ExplodedPhone />
    </group>
  );
}

/* ==========================================================================
   OFFERS & NEW ARRIVALS — a small stage with four spot-lit displays.
   ========================================================================== */
function starShape() {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 0.3 : 0.13;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const x = Math.cos(a) * r,
      y = Math.sin(a) * r;
    if (i === 0) s.moveTo(x, y);
    else s.lineTo(x, y);
  }
  s.closePath();
  return s;
}
const starGeo = new THREE.ExtrudeGeometry(starShape(), { depth: 0.08, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 1 });
starGeo.translate(0, 0, -0.04);

function tokenTexture(text: string, bg: string, fg: string) {
  return signTexture({ title: text, accent: fg === "#fff" ? bg : fg });
}

function OfferProp({ type }: { type: string }) {
  const tagMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: tokenTexture(type === "percent" ? "%" : "NEW", "#e2b857", "#ffcf5c"),
        transparent: true,
        depthWrite: false,
        toneMapped: false,
        side: THREE.DoubleSide,
      }),
    [type],
  );
  if (type === "star") return <mesh geometry={starGeo} material={MAT.gold} scale={1.15} />;
  if (type === "percent") {
    return (
      <group>
        <mesh material={MAT.gold} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.34, 0.34, 0.05, 36]} />
        </mesh>
        <mesh geometry={GEO.unitPlane} material={tagMat} scale={[1.9, 0.4, 1]} position={[0, 0, 0.03]} />
        <mesh geometry={GEO.unitPlane} material={tagMat} scale={[1.9, 0.4, 1]} position={[0, 0, -0.03]} rotation={[0, Math.PI, 0]} />
      </group>
    );
  }
  if (type === "combo") {
    return (
      <group>
        <PhoneModel color="#7a6fc0" scale={0.42} position={[-0.12, 0.02, 0]} rotation={[0, 0.3, 0.08]} />
        <mesh material={MAT.white} position={[0.2, -0.16, 0.08]}>
          <boxGeometry args={[0.2, 0.26, 0.12]} />
        </mesh>
        <mesh material={MAT.black} position={[0.2, 0.12, 0.05]} rotation={[0, 0, Math.PI / 2]}>
          <capsuleGeometry args={[0.07, 0.1, 6, 12]} />
        </mesh>
      </group>
    );
  }
  return (
    <group>
      <PhoneModel color="#27b08e" scale={0.56} />
      <mesh geometry={GEO.unitPlane} material={tagMat} scale={[1.5, 0.3125, 1]} position={[0, 0.58, 0.06]} />
    </group>
  );
}

function Spotlight({ x, color }: { x: number; color: string }) {
  const mat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.07,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
    [color],
  );
  return (
    <mesh material={mat} position={[x, 3.3, 2.3]}>
      <coneGeometry args={[0.85, 4.4, 24, 1, true]} />
    </mesh>
  );
}

export function OffersBay({ dept }: { dept: Department }) {
  const stage = useRef<THREE.Mesh>(null!);
  useFrame((_, dt) => {
    if (stage.current) stage.current.rotation.y += dt * 0.15;
  });
  return (
    <group>
      <mesh ref={stage} material={MAT.platform} position={[0, 0.07, 2.3]}>
        <cylinderGeometry args={[4.35, 4.45, 0.14, 48]} />
      </mesh>
      <mesh material={glowMat(dept.accent)} position={[0, 0.145, 2.3]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[4.28, 4.34, 96]} />
      </mesh>
      {dept.sections.map((s, i) => (
        <group key={s.id}>
          <Spotlight x={s.pos[0]} color={i % 2 ? "#7fe0b0" : "#ffcf5c"} />
          <Kiosk dept={dept} section={{ ...s, pos: [s.pos[0], 0.14, s.pos[2]] }} index={i}>
            <OfferProp type={s.prop ?? "new"} />
          </Kiosk>
        </group>
      ))}
    </group>
  );
}
