import * as THREE from "three";

/**
 * Canvas-drawn textures. Everything the 3D scenes print (brand plaques, neon
 * department signs, shelf labels, floor medallion) is generated in the browser,
 * so the showroom needs no texture downloads and works offline.
 */
const cache = new Map<string, THREE.Texture>();

let family: string | null = null;
export function displayFamily() {
  if (family) return family;
  if (typeof document === "undefined") return "sans-serif";
  const v = getComputedStyle(document.documentElement).getPropertyValue("--font-sora").trim();
  family = `${v ? `${v}, ` : ""}"Segoe UI", system-ui, -apple-system, Arial, sans-serif`;
  return family;
}
const font = (weight: number, size: number, mono = false) =>
  `${weight} ${size}px ${mono ? '"Courier New", ui-monospace, monospace' : displayFamily()}`;

function finish(canvas: HTMLCanvasElement, key: string) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.needsUpdate = true;
  cache.set(key, tex);
  return tex;
}

function canvasOf(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  return { c, ctx };
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, weight: number, start: number, mono = false) {
  let size = start;
  ctx.font = font(weight, size, mono);
  while (ctx.measureText(text).width > maxWidth && size > 12) {
    size -= 2;
    ctx.font = font(weight, size, mono);
  }
  return size;
}

function shade(hex: string, amount: number) {
  const c = new THREE.Color(hex);
  const t = amount < 0 ? 0 : 1;
  const k = Math.abs(amount);
  c.r += (t - c.r) * k;
  c.g += (t - c.g) * k;
  c.b += (t - c.b) * k;
  return `#${c.getHexString()}`;
}

/** Glossy brand tile, like the plaques in the shop's promo artwork. */
export function plaqueTexture(opts: {
  text: string;
  bg: string;
  fg: string;
  face?: "wide" | "mono" | "light";
}) {
  const key = `plaque|${opts.text}|${opts.bg}|${opts.fg}|${opts.face ?? ""}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const W = 512,
    H = 320;
  const { c, ctx } = canvasOf(W, H);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, shade(opts.bg, 0.22));
  g.addColorStop(0.5, opts.bg);
  g.addColorStop(1, shade(opts.bg, -0.3));
  roundRect(ctx, 6, 6, W - 12, H - 12, 58);
  ctx.fillStyle = g;
  ctx.fill();
  // inner bevel highlight
  ctx.lineWidth = 6;
  ctx.strokeStyle = "rgba(255,255,255,0.28)";
  roundRect(ctx, 14, 14, W - 28, H - 28, 50);
  ctx.stroke();
  // gloss
  const gloss = ctx.createLinearGradient(0, 0, 0, H * 0.55);
  gloss.addColorStop(0, "rgba(255,255,255,0.26)");
  gloss.addColorStop(1, "rgba(255,255,255,0)");
  roundRect(ctx, 22, 20, W - 44, H * 0.42, 44);
  ctx.fillStyle = gloss;
  ctx.fill();

  const weight = opts.face === "light" ? 600 : 800;
  const mono = opts.face === "mono";
  const text = opts.text;
  if (opts.face === "wide" || mono) {
    try {
      (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = mono ? "10px" : "5px";
    } catch {
      /* letterSpacing unsupported — fine */
    }
  }
  fitText(ctx, text, W - 110, weight, 118, mono);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.shadowColor = "rgba(0,0,0,0.35)";
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 4;
  ctx.fillStyle = opts.fg;
  ctx.fillText(text, W / 2, H / 2 + 6);
  return finish(c, key);
}

/** Neon department sign: glowing title with a thin subtitle. */
export function signTexture(opts: { title: string; subtitle?: string; accent: string }) {
  const key = `sign|${opts.title}|${opts.subtitle ?? ""}|${opts.accent}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const W = 1536,
    H = 320;
  const { c, ctx } = canvasOf(W, H);
  ctx.clearRect(0, 0, W, H);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  try {
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = "14px";
  } catch {
    /* ignore */
  }
  const title = opts.title.toUpperCase();
  fitText(ctx, title, W - 160, 800, 150);
  const y = opts.subtitle ? H * 0.42 : H * 0.5;
  for (const blur of [60, 30, 12]) {
    ctx.shadowColor = opts.accent;
    ctx.shadowBlur = blur;
    ctx.fillStyle = opts.accent;
    ctx.fillText(title, W / 2, y);
  }
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#fffdf5";
  ctx.fillText(title, W / 2, y);
  if (opts.subtitle) {
    try {
      (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = "10px";
    } catch {
      /* ignore */
    }
    ctx.font = font(500, 44);
    ctx.fillStyle = "rgba(255,255,255,0.72)";
    ctx.fillText(opts.subtitle.toUpperCase(), W / 2, H * 0.8);
  }
  return finish(c, key);
}

/** Small engraved label used on pedestals and shelves. */
export function labelTexture(opts: { text: string; fg?: string; bg?: string; border?: string }) {
  const fg = opts.fg ?? "#f6e3a6";
  const bg = opts.bg ?? "#101012";
  const border = opts.border ?? "rgba(226,184,87,0.55)";
  const key = `label|${opts.text}|${fg}|${bg}|${border}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const W = 512,
    H = 128;
  const { c, ctx } = canvasOf(W, H);
  roundRect(ctx, 4, 4, W - 8, H - 8, 28);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = border;
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  fitText(ctx, opts.text, W - 60, 700, 54);
  ctx.fillStyle = fg;
  ctx.fillText(opts.text, W / 2, H / 2 + 3);
  return finish(c, key);
}

/** Soft radial glow sprite (use with additive blending). */
export function glowTexture(color = "#e2b857", falloff = 0.0) {
  const key = `glow|${color}|${falloff}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const S = 256;
  const { c, ctx } = canvasOf(S, S);
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  const col = new THREE.Color(color);
  const rgb = `${Math.round(col.r * 255)},${Math.round(col.g * 255)},${Math.round(col.b * 255)}`;
  g.addColorStop(0, `rgba(${rgb},1)`);
  g.addColorStop(0.25 + falloff, `rgba(${rgb},0.45)`);
  g.addColorStop(0.6, `rgba(${rgb},0.1)`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  return finish(c, key);
}

/** Dark blob used as a cheap contact shadow under objects. */
export function shadowTexture() {
  const key = "shadow";
  const hit = cache.get(key);
  if (hit) return hit;
  const S = 128;
  const { c, ctx } = canvasOf(S, S);
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, "rgba(0,0,0,0.75)");
  g.addColorStop(0.55, "rgba(0,0,0,0.28)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  return finish(c, key);
}

/** Phone wallpaper: a soft aurora tinted with the handset colour. */
export function screenTexture(tint: string) {
  const key = `screen|${tint}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const W = 128,
    H = 256;
  const { c, ctx } = canvasOf(W, H);
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, shade(tint, 0.45));
  g.addColorStop(0.45, tint);
  g.addColorStop(1, "#050507");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  const r = ctx.createRadialGradient(W * 0.75, H * 0.3, 2, W * 0.75, H * 0.3, W);
  r.addColorStop(0, "rgba(255,240,190,0.75)");
  r.addColorStop(1, "rgba(255,240,190,0)");
  ctx.fillStyle = r;
  ctx.fillRect(0, 0, W, H);
  // clock-ish bar + dock dots to read as a screen
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  roundRect(ctx, W * 0.3, H * 0.16, W * 0.4, 9, 4);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  for (let i = 0; i < 4; i++) {
    roundRect(ctx, 16 + i * 26, H - 40, 18, 18, 5);
    ctx.fill();
  }
  return finish(c, key);
}

/** Polished showroom floor: faint rings and spokes with a gold SLV medallion. */
export function floorTexture() {
  const key = "floor";
  const hit = cache.get(key);
  if (hit) return hit;
  const S = 1024;
  const { c, ctx } = canvasOf(S, S);
  ctx.fillStyle = "#09090b";
  ctx.fillRect(0, 0, S, S);
  const g = ctx.createRadialGradient(S / 2, S / 2, 20, S / 2, S / 2, S / 2);
  g.addColorStop(0, "rgba(40,60,48,0.9)");
  g.addColorStop(0.35, "rgba(16,20,18,0.9)");
  g.addColorStop(1, "rgba(5,5,6,1)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  ctx.translate(S / 2, S / 2);
  ctx.strokeStyle = "rgba(226,184,87,0.16)";
  ctx.lineWidth = 1.5;
  for (let r = 60; r < S / 2; r += 56) {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.strokeStyle = "rgba(226,184,87,0.09)";
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 60, Math.sin(a) * 60);
    ctx.lineTo(Math.cos(a) * S, Math.sin(a) * S);
    ctx.stroke();
  }
  // medallion
  ctx.strokeStyle = "rgba(226,184,87,0.7)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 54, 0, Math.PI * 2);
  ctx.stroke();
  ctx.rotate(Math.PI / 4);
  ctx.strokeRect(-26, -26, 52, 52);
  ctx.rotate(-Math.PI / 4);
  ctx.fillStyle = "rgba(246,227,166,0.9)";
  ctx.font = font(800, 20);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("SLV", 0, 1);
  return finish(c, key);
}

/** Vertical gradient for the hall backdrop. */
export function backdropTexture() {
  const key = "backdrop";
  const hit = cache.get(key);
  if (hit) return hit;
  const { c, ctx } = canvasOf(16, 512);
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, "#020203");
  g.addColorStop(0.45, "#07100c");
  g.addColorStop(0.75, "#0c1d15");
  g.addColorStop(1, "#050506");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 16, 512);
  return finish(c, key);
}

export function disposeTextures() {
  cache.forEach((t) => t.dispose());
  cache.clear();
}
