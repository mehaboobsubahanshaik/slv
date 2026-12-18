"use client";

import { useCallback, useState } from "react";
import type { ThreeEvent } from "@react-three/fiber";
import type { Department, Section } from "@/lib/departments";
import { useShowroom } from "@/lib/stores/showroom";
import { setCursor } from "../common/utils";

/**
 * Drag bookkeeping shared by the DOM gesture layer and the 3D click handlers:
 * a pointer that travelled is a look/swipe gesture, not a tap on a shelf.
 */
export const gesture = { moved: false };

/** Hover + click behaviour for anything the visitor can walk up to. */
export function useSectionTarget(dept: Department, section: Section) {
  const active = useShowroom((s) => s.dept === dept.id);
  const selected = useShowroom((s) => s.dept === dept.id && s.section === section.id);
  const [hovered, setHovered] = useState(false);

  const onPointerOver = useCallback(
    (e: ThreeEvent<PointerEvent>) => {
      if (useShowroom.getState().dept !== dept.id) return;
      e.stopPropagation();
      setHovered(true);
      setCursor(true);
      useShowroom.getState().setHover(dept.id, section.id);
    },
    [dept.id, section.id],
  );
  const onPointerOut = useCallback(() => {
    setHovered(false);
    setCursor(false);
    useShowroom.getState().setHover(null, null);
  }, []);
  const onClick = useCallback(
    (e: ThreeEvent<MouseEvent>) => {
      // from the hub (or another department) a click walks to the bay first
      if (useShowroom.getState().dept !== dept.id) return;
      e.stopPropagation();
      if (gesture.moved) return;
      useShowroom.getState().goSection(dept.id, section.id);
    },
    [dept.id, section.id],
  );

  return { active, selected, hovered, handlers: { onPointerOver, onPointerOut, onClick } };
}
