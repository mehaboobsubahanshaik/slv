/**
 * Asset pipeline for the SLV storefront.
 *
 * Takes the owner's original photographs in ../assets/shop and produces the
 * web-ready files used by the site:
 *   - ambassador.webp   transparent cut-out of the shop ambassador (hero)
 *   - slv-badge.webp    transparent "SLV MOBILES" badge from the promo artwork
 *   - hero-poster.webp  the full promo artwork (2D fallback + social preview)
 *   - shop-*.webp       showroom photographs for the About page
 *
 * Run with:  node scripts/build-assets.mjs
 */
import sharp from "sharp";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.resolve(here, "../../assets/shop");
const OUT = path.resolve(here, "../public/images");

const BG_THRESHOLD = 16; // pixels darker than this (max channel) count as backdrop

async function loadRaw(file) {
  const { data, info } = await sharp(file)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

/** Flood-fill the dark backdrop inwards from the borders of a region. */
function backdropMask(img, isBlocked) {
  const { data, width, height } = img;
  const bg = new Uint8Array(width * height);
  const stack = [];
  const dark = (i) =>
    Math.max(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]) <= BG_THRESHOLD;
  const push = (x, y) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const i = y * width + x;
    if (bg[i] || !(dark(i) || isBlocked(x, y))) return;
    bg[i] = 1;
    stack.push(i);
  };
  for (let x = 0; x < width; x++) {
    push(x, 0);
    push(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    push(0, y);
    push(width - 1, y);
  }
  while (stack.length) {
    const i = stack.pop();
    const x = i % width;
    const y = (i - x) / width;
    push(x + 1, y);
    push(x - 1, y);
    push(x, y + 1);
    push(x, y - 1);
  }
  return bg;
}

/** Keep only the connected foreground blob that contains the seed point. */
function componentFrom(img, bg, seedX, seedY) {
  const { width, height } = img;
  const keep = new Uint8Array(width * height);
  const stack = [seedY * width + seedX];
  keep[stack[0]] = 1;
  while (stack.length) {
    const i = stack.pop();
    const x = i % width;
    const y = (i - x) / width;
    for (const [nx, ny] of [
      [x + 1, y],
      [x - 1, y],
      [x, y + 1],
      [x, y - 1],
    ]) {
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const j = ny * width + nx;
      if (keep[j] || bg[j]) continue;
      keep[j] = 1;
      stack.push(j);
    }
  }
  return keep;
}

function bounds(mask, width, height) {
  let x0 = width,
    y0 = height,
    x1 = 0,
    y1 = 0;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (mask[y * width + x]) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  return { x0, y0, x1, y1 };
}

async function cutout(img, mask, outFile, { pad = 6, feather = 0.8 } = {}) {
  const { data, width, height } = img;
  const b = bounds(mask, width, height);
  const left = Math.max(0, b.x0 - pad);
  const top = Math.max(0, b.y0 - pad);
  const w = Math.min(width, b.x1 + pad + 1) - left;
  const h = Math.min(height, b.y1 + pad + 1) - top;

  // Soft alpha: blur the binary mask a touch so edges are not jagged.
  const alphaFull = Buffer.alloc(width * height);
  for (let i = 0; i < mask.length; i++) alphaFull[i] = mask[i] ? 255 : 0;
  const alpha = await sharp(alphaFull, { raw: { width, height, channels: 1 } })
    .extract({ left, top, width: w, height: h })
    .blur(feather)
    .extractChannel(0)
    .raw()
    .toBuffer();

  const rgba = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const s = ((y + top) * width + (x + left)) * 4;
      const d = (y * w + x) * 4;
      rgba[d] = data[s];
      rgba[d + 1] = data[s + 1];
      rgba[d + 2] = data[s + 2];
      rgba[d + 3] = alpha[y * w + x];
    }
  await sharp(rgba, { raw: { width: w, height: h, channels: 4 } })
    .webp({ quality: 92, alphaQuality: 95 })
    .toFile(outFile);
  return { left, top, width: w, height: h };
}

async function main() {
  await mkdir(OUT, { recursive: true });
  const promo = path.join(SRC, "promo-ambassador.webp");
  const img = await loadRaw(promo);
  const { width, height } = img;
  console.log(`promo artwork ${width}x${height}`);

  // --- Ambassador ---------------------------------------------------------
  // The badge overlaps his waist, so everything from the badge's top edge down
  // is treated as backdrop for this pass. Two brand tiles in the artwork touch
  // him (one against his hair, one on a thumb tip); those seams are separated
  // by colour so only the person remains.
  const BADGE_TOP = 617;
  const px = (x, y) => {
    const i = (y * width + x) * 4;
    return [img.data[i], img.data[i + 1], img.data[i + 2]];
  };
  const seams = [
    // yellow tile against the hair
    {
      x0: 722, y0: 60, x1: 750, y1: 264,
      cut: (x, y) => {
        const [r, g, b] = px(x, y);
        return x === 738 || (r > 135 && g > 95 && r - b > 70);
      },
    },
    // blue tile resting on the right thumb: keep skin tones only
    {
      x0: 1492, y0: 418, x1: 1550, y1: 462,
      cut: (x, y) => {
        const [r, , b] = px(x, y);
        return !(r > 135 && r - b > 28);
      },
    },
  ];
  const seamCut = (x, y) =>
    seams.some((s) => x >= s.x0 && x <= s.x1 && y >= s.y0 && y <= s.y1 && s.cut(x, y));
  const personBg = backdropMask(img, (x, y) => y >= BADGE_TOP || seamCut(x, y));
  // seam pixels that the flood fill did not reach still must not bridge blobs
  for (const s of seams)
    for (let y = s.y0; y <= s.y1; y++)
      for (let x = s.x0; x <= s.x1; x++)
        if (s.cut(x, y)) personBg[y * width + x] = 1;
  const person = componentFrom(img, personBg, Math.round(width / 2), 470);
  const p = await cutout(img, person, path.join(OUT, "ambassador.webp"), { pad: 4 });
  console.log("ambassador.webp", p);

  // --- SLV badge ----------------------------------------------------------
  // a sliver of shirt shows above the badge's centre tab; drop it too
  const badgeBg = backdropMask(
    img,
    (x, y) => y < BADGE_TOP + 1 || (y < 630 && x > 690 && x < 1030),
  );
  const badge = componentFrom(img, badgeBg, Math.round(width / 2), 720);
  const bInfo = await cutout(img, badge, path.join(OUT, "slv-badge.webp"));
  console.log("slv-badge.webp", bInfo);

  // --- Poster + showroom photographs ---------------------------------------
  await sharp(promo).webp({ quality: 88 }).toFile(path.join(OUT, "hero-poster.webp"));
  const photos = [
    ["shop-interior-shelves.webp", "shop-shelves.webp", 1600],
    ["shop-interior-counter.webp", "shop-counter.webp", 900],
    ["visiting-card.jpg", "shop-card.webp", 1400],
  ];
  for (const [src, out, w] of photos) {
    await sharp(path.join(SRC, src))
      .resize({ width: w, withoutEnlargement: true })
      .webp({ quality: 84 })
      .toFile(path.join(OUT, out));
    console.log(out);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
