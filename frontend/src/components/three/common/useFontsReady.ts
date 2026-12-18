"use client";

import { useEffect, useState } from "react";
import { displayFamily } from "../textures";

/**
 * Canvas textures are drawn with the site's display font, so the 3D scenes wait
 * for it (briefly) before painting signs and plaques.
 */
export function useFontsReady() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    const done = () => alive && setReady(true);
    const fam = displayFamily();
    const fonts = document.fonts;
    if (!fonts?.load) {
      done();
      return;
    }
    Promise.all([500, 600, 700, 800].map((w) => fonts.load(`${w} 48px ${fam}`)))
      .catch(() => undefined)
      .then(done);
    const t = window.setTimeout(done, 2500);
    return () => {
      alive = false;
      window.clearTimeout(t);
    };
  }, []);
  return ready;
}
