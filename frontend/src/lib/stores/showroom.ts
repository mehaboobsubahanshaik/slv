import { create } from "zustand";
import { DEPARTMENTS, departmentById, type DepartmentId } from "@/lib/departments";

/**
 * Where the visitor is standing in the virtual showroom.
 *   dept === null            → the central hub, looking at every department
 *   dept set, section null   → standing in front of one department
 *   dept + section           → walked up to a shelf / brand kiosk (panel open)
 */
type ShowroomState = {
  dept: DepartmentId | null;
  section: string | null;
  hoverDept: DepartmentId | null;
  hoverSection: string | null;
  ready: boolean;
  /** true once the entrance fly-in has finished */
  arrived: boolean;
  /** sideways look/strafe offset from dragging, in world units */
  pan: number;
  goHub: () => void;
  goDept: (id: DepartmentId) => void;
  goSection: (dept: DepartmentId, section: string) => void;
  back: () => void;
  step: (dir: 1 | -1) => void;
  setHover: (dept: DepartmentId | null, section?: string | null) => void;
  setReady: (v: boolean) => void;
  setArrived: (v: boolean) => void;
  setPan: (v: number) => void;
};

export const useShowroom = create<ShowroomState>((set, get) => ({
  dept: null,
  section: null,
  hoverDept: null,
  hoverSection: null,
  ready: false,
  arrived: false,
  pan: 0,
  goHub: () => set({ dept: null, section: null, pan: 0 }),
  goDept: (dept) => set({ dept, section: null, pan: 0 }),
  goSection: (dept, section) => set({ dept, section, pan: 0 }),
  back: () => {
    const { dept, section } = get();
    if (section) set({ section: null, pan: 0 });
    else if (dept) set({ dept: null, pan: 0 });
  },
  step: (dir) => {
    const { dept, section } = get();
    if (!dept) {
      // from the hub, step into the centre department first
      set({ dept: dir > 0 ? "mobiles" : "mobiles", section: null, pan: 0 });
      return;
    }
    const d = departmentById(dept)!;
    if (section) {
      const i = d.sections.findIndex((s) => s.id === section);
      const n = d.sections.length;
      set({ section: d.sections[(i + dir + n) % n].id, pan: 0 });
      return;
    }
    const i = DEPARTMENTS.findIndex((x) => x.id === dept);
    const n = DEPARTMENTS.length;
    set({ dept: DEPARTMENTS[(i + dir + n) % n].id, section: null, pan: 0 });
  },
  setHover: (hoverDept, hoverSection = null) => set({ hoverDept, hoverSection }),
  setReady: (ready) => set({ ready }),
  setArrived: (arrived) => set({ arrived }),
  setPan: (pan) => set({ pan }),
}));

/** Layout shared by the DOM panel and the 3D camera, so the camera can keep
 *  whatever is selected inside the part of the screen the panel leaves free. */
export const PANEL_W = 408;
export const SHEET_FRACTION = 0.54;
export const DESKTOP_MIN = 1024;

export function showroomInsets(width: number, height: number, panelOpen: boolean) {
  const top = 116; // header + breadcrumb
  if (!panelOpen) return { top, right: 0, bottom: 0 };
  if (width >= DESKTOP_MIN) return { top, right: PANEL_W + 16, bottom: 132 };
  return { top, right: 0, bottom: Math.round(height * SHEET_FRACTION) };
}
