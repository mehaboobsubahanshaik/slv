"use client";

import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import gsap from "gsap";
import * as THREE from "three";
import { BAY_RADIUS, departmentById, sectionById, type DepartmentId } from "@/lib/departments";
import { showroomInsets, useShowroom } from "@/lib/stores/showroom";
import { damp } from "../common/utils";

export const SHOWROOM_FOV = 50;

type View = {
  /** direction the camera faces, degrees around the hub */
  theta: number;
  /** camera distance from the hub centre along that direction (negative = towards the entrance) */
  camR: number;
  camH: number;
  camX: number;
  tgtR: number;
  tgtH: number;
  tgtX: number;
};

/** what the camera frames when a section is selected: centre height above the
 *  section's position, and the size of the thing on display (world units) */
const FOCUS: Record<DepartmentId, { lift: number; h: number; w: number }> = {
  mobiles: { lift: 1.62, h: 2.0, w: 1.5 },
  gadgets: { lift: 1.55, h: 2.0, w: 1.5 },
  offers: { lift: 1.5, h: 2.5, w: 2.4 },
  accessories: { lift: 0.1, h: 1.35, w: 2.3 },
  repairs: { lift: 0, h: 1.3, w: 2.5 },
};

const TAN = Math.tan(THREE.MathUtils.degToRad(SHOWROOM_FOV / 2));

function viewFor(deptId: DepartmentId | null, sectionId: string | null, width: number, height: number): View {
  const aspect = width / height;
  const portrait = aspect < 0.9;
  if (!deptId) {
    return {
      theta: 0,
      camR: portrait ? -14 : -10.5,
      camH: portrait ? 5.4 : 4.9,
      camX: 0,
      tgtR: BAY_RADIUS,
      tgtH: portrait ? 2.7 : 1.9,
      tgtX: 0,
    };
  }
  const d = departmentById(deptId)!;
  const s = sectionById(d, sectionId);
  if (!s) {
    // far enough to hold the whole front row where the screen allows; phones drag to pan
    const dist = THREE.MathUtils.clamp(9.9 / aspect + 2.4, 8.8, 14.5);
    return { theta: d.theta, camR: BAY_RADIUS - dist, camH: 3.05, camX: 0, tgtR: BAY_RADIUS, tgtH: 2.3, tgtX: 0 };
  }
  // fit the display into the area the product panel leaves free
  const [sx, sy, sz] = s.pos;
  const f = FOCUS[d.id];
  const ins = showroomInsets(width, height, true);
  const freeH = Math.max(0.2, (height - ins.top - ins.bottom) / height);
  const freeW = Math.max(0.3, (width - ins.right) / width);
  const fit = Math.max(f.h / (2 * TAN * freeH), f.w / (2 * TAN * aspect * freeW));
  const dist = THREE.MathUtils.clamp(fit * 1.22, 3.4, 9.5);
  const y = sy + f.lift;
  return {
    theta: d.theta,
    tgtR: BAY_RADIUS - sz,
    tgtX: sx,
    tgtH: y,
    camR: BAY_RADIUS - sz - dist,
    camX: sx * 0.92,
    camH: y + dist * 0.12,
  };
}

/**
 * Camera-based navigation. Every stop in the showroom (hub, department,
 * shelf) is a small set of polar parameters; GSAP tweens between them so the
 * camera sweeps around the hub in an arc rather than cutting through it.
 */
export function ShowroomCameraRig({ reducedMotion }: { reducedMotion: boolean }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const size = useThree((s) => s.size);
  const dept = useShowroom((s) => s.dept);
  const section = useShowroom((s) => s.section);
  const setArrived = useShowroom((s) => s.setArrived);

  // start outside the entrance arch and glide in
  const v = useRef<View>({ theta: 0, camR: -30, camH: 2.6, camX: 0, tgtR: BAY_RADIUS, tgtH: 2.6, tgtX: 0 });
  const first = useRef(true);
  const look = useRef(new THREE.Vector2());
  const pan = useRef(0);
  const offset = useRef(new THREE.Vector2());
  const target = useRef(new THREE.Vector3());

  useEffect(() => {
    const to = viewFor(dept, section, size.width, size.height);
    const intro = first.current;
    first.current = false;
    const tween = gsap.to(v.current, {
      ...to,
      duration: reducedMotion ? 0.01 : intro ? 2.8 : section ? 1.35 : 1.7,
      ease: intro ? "power2.out" : "power3.inOut",
      overwrite: true,
      onComplete: () => {
        if (intro) setArrived(true);
      },
    });
    return () => {
      // a newer tween overwrites this one; only make sure "arrived" still fires
      if (intro && tween.progress() < 1) setArrived(true);
    };
  }, [dept, section, size.width, size.height, reducedMotion, setArrived]);

  useFrame((state, dt) => {
    const p = v.current;
    const s = useShowroom.getState();
    const t = state.clock.elapsedTime;
    const idle = !s.dept && s.arrived && !reducedMotion ? Math.sin(t * 0.14) * 14 : 0;

    const k = damp(4, dt);
    const lookScale = s.section ? 0.3 : 1;
    look.current.x += (state.pointer.x * 1.1 * lookScale - look.current.x) * k;
    look.current.y += (state.pointer.y * 0.4 * lookScale - look.current.y) * k;
    pan.current += (s.pan - pan.current) * damp(8, dt);

    const th = THREE.MathUtils.degToRad(p.theta + idle);
    const dx = Math.sin(th),
      dz = -Math.cos(th);
    const rx = Math.cos(th),
      rz = Math.sin(th);
    const cx = p.camX + pan.current;
    const tx = p.tgtX + pan.current + look.current.x;

    camera.position.set(dx * p.camR + rx * cx, p.camH, dz * p.camR + rz * cx);
    target.current.set(dx * p.tgtR + rx * tx, p.tgtH + look.current.y, dz * p.tgtR + rz * tx);
    camera.lookAt(target.current);

    // keep the subject clear of the product panel (side drawer / bottom sheet)
    const o = offset.current;
    const ins = showroomInsets(state.size.width, state.size.height, Boolean(s.dept && s.section));
    const wantX = ins.right / 2;
    const wantY = ins.bottom ? (ins.bottom - ins.top) / 2 : 0;
    o.x += (wantX - o.x) * damp(5, dt);
    o.y += (wantY - o.y) * damp(5, dt);
    if (Math.abs(o.x) > 0.5 || Math.abs(o.y) > 0.5) {
      camera.setViewOffset(state.size.width, state.size.height, o.x, o.y, state.size.width, state.size.height);
    } else if (camera.view?.enabled) {
      camera.clearViewOffset();
    }
  });

  return null;
}
