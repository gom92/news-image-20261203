// News poster: sums up Thursday 3 December 2026 in one 1024x1024 PNG.
//
// The program draws the whole poster itself: a navy masthead with the date,
// six story panels (icon + kicker + headline + summary) and a sources footer.
// All copy is real news from 3 December 2026, verified the same day against
// AFP / Reuters / BBC / Al Jazeera. The text glyphs come from atlas.json,
// a grayscale-alpha atlas rendered in-session from DejaVu by gen-atlas.py;
// main.ts stamps each strip in its panel colour, draws every panel, icon and
// background in code, and encodes the PNG with node:zlib. No network, no
// randomness: two runs write identical bytes.
//
// Usage: node main.ts   (writes $MAKEFUN_OUTPUT_DIR/entry.png, default /output)

import { deflateSync, gunzipSync } from 'node:zlib';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const W = 1024;
const H = 1024;

// ---- palette ----
const PAPER: RGB = [246, 241, 231];
const NAVY: RGB = [22, 35, 63];
const GOLD: RGB = [217, 164, 65];
const WHITE: RGB = [255, 255, 255];
const PANEL_LINE: RGB = [221, 213, 195];
const INK: RGB = [28, 25, 23];
const BODY: RGB = [87, 83, 78];
const FOOT: RGB = [120, 113, 108];

type RGB = [number, number, number];

interface Strip { x: number; y: number; w: number; h: number }
interface Atlas { width: number; height: number; data: string; strips: Record<string, Strip> }

const ACCENTS: RGB[] = [
  [185, 28, 28], // Ukraine — red
  [29, 78, 216], // NATO — blue
  [180, 83, 9], // Asia — amber
  [76, 29, 149], // Space — purple
  [21, 128, 61], // Tech — green
  [154, 52, 18], // Middle East — burnt orange
];

// ---- pixel buffer ----
const buf = new Uint8Array(W * H * 3);
function fillAll(c: RGB): void {
  for (let i = 0; i < W * H; i++) {
    buf[i * 3] = c[0];
    buf[i * 3 + 1] = c[1];
    buf[i * 3 + 2] = c[2];
  }
}
function setPx(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  buf[i] = c[0];
  buf[i + 1] = c[1];
  buf[i + 2] = c[2];
}
function blendPx(x: number, y: number, c: RGB, a: number): void {
  if (x < 0 || y < 0 || x >= W || y >= H || a <= 0) return;
  const i = (y * W + x) * 3;
  const inv = 255 - a;
  buf[i] = Math.round((c[0] * a + buf[i] * inv) / 255);
  buf[i + 1] = Math.round((c[1] * a + buf[i + 1] * inv) / 255);
  buf[i + 2] = Math.round((c[2] * a + buf[i + 2] * inv) / 255);
}
function fillRect(x0: number, y0: number, w: number, h: number, c: RGB): void {
  for (let y = Math.max(0, y0); y < Math.min(H, y0 + h); y++) {
    for (let x = Math.max(0, x0); x < Math.min(W, x0 + w); x++) setPx(x, y, c);
  }
}
function fillCircle(cx: number, cy: number, r: number, c: RGB): void {
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy <= r * r) setPx(x, y, c);
    }
  }
}
function fillPoly(pts: [number, number][], c: RGB): void {
  // Scanline fill (even-odd).
  let minY = H;
  let maxY = -1;
  for (const [, y] of pts) {
    minY = Math.min(minY, Math.floor(y));
    maxY = Math.max(maxY, Math.ceil(y));
  }
  for (let y = Math.max(0, minY); y <= Math.min(H - 1, maxY); y++) {
    const xs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const [x1, y1] = pts[i]!;
      const [x2, y2] = pts[(i + 1) % pts.length]!;
      if ((y1 <= y && y2 > y) || (y2 <= y && y1 > y)) {
        xs.push(x1 + ((y - y1) * (x2 - x1)) / (y2 - y1));
      }
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      for (let x = Math.ceil(xs[k]!); x <= Math.floor(xs[k + 1]!); x++) setPx(x, y, c);
    }
  }
}
function thickLine(x0: number, y0: number, x1: number, y1: number, t: number, c: RGB): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const steps = Math.ceil(len);
  for (let s = 0; s <= steps; s++) {
    const x = Math.round(x0 + (dx * s) / steps);
    const y = Math.round(y0 + (dy * s) / steps);
    fillCircle(x, y, t / 2, c);
  }
}

// ---- text atlas ----
const here = dirname(fileURLToPath(import.meta.url));
const atlas: Atlas = JSON.parse(readFileSync(join(here, 'atlas.json'), 'utf8'));
const alpha = gunzipSync(Buffer.from(atlas.data, 'base64'));
function stamp(id: string, tx: number, ty: number, c: RGB): void {
  const s = atlas.strips[id]!;
  for (let y = 0; y < s.h; y++) {
    for (let x = 0; x < s.w; x++) {
      const a = alpha[(s.y + y) * atlas.width + (s.x + x)]!;
      if (a > 0) blendPx(tx + x, ty + y, c, a);
    }
  }
}
function stampCentred(id: string, ty: number, c: RGB): void {
  const s = atlas.strips[id]!;
  stamp(id, Math.round((W - s.w) / 2), ty, c);
}

// ---- icons (white pictograms on the accent square) ----
function iconBurst(cx: number, cy: number, r: number): void {
  const pts: [number, number][] = [];
  for (let i = 0; i < 16; i++) {
    const ang = (i * Math.PI) / 8;
    const rr = i % 2 === 0 ? r : r * 0.45;
    pts.push([cx + rr * Math.cos(ang), cy + rr * Math.sin(ang)]);
  }
  fillPoly(pts, WHITE);
  fillCircle(cx, cy, r * 0.28, GOLD);
}
function iconShield(cx: number, cy: number, s: number): void {
  const w = s * 0.62;
  const h = s * 0.78;
  fillPoly(
    [
      [cx - w / 2, cy - h / 2],
      [cx + w / 2, cy - h / 2],
      [cx + w / 2, cy - h * 0.05],
      [cx, cy + h / 2],
      [cx - w / 2, cy - h * 0.05],
    ],
    WHITE,
  );
  fillCircle(cx, cy - h * 0.06, s * 0.1, NAVY);
}
function iconCircles(cx: number, cy: number, r: number): void {
  // Two overlapping circles (unity / two flags), sized to fit the 64px square.
  const rad = r * 0.38;
  const off = r * 0.28;
  fillCircle(cx - off, cy, rad, WHITE);
  fillCircle(cx + off, cy, rad, GOLD);
}
function iconRocket(cx: number, cy: number, s: number): void {
  const bw = s * 0.3;
  const bh = s * 0.52;
  // flame
  fillPoly(
    [
      [cx - bw * 0.32, cy + bh / 2],
      [cx + bw * 0.32, cy + bh / 2],
      [cx, cy + bh / 2 + s * 0.3],
    ],
    GOLD,
  );
  // fins
  fillPoly(
    [
      [cx - bw / 2, cy + bh * 0.1],
      [cx - bw / 2 - s * 0.16, cy + bh / 2],
      [cx - bw / 2, cy + bh / 2],
    ],
    WHITE,
  );
  fillPoly(
    [
      [cx + bw / 2, cy + bh * 0.1],
      [cx + bw / 2 + s * 0.16, cy + bh / 2],
      [cx + bw / 2, cy + bh / 2],
    ],
    WHITE,
  );
  // body + nose
  fillRect(Math.round(cx - bw / 2), Math.round(cy - bh / 2), Math.round(bw), Math.round(bh), WHITE);
  fillPoly(
    [
      [cx - bw / 2, cy - bh / 2],
      [cx + bw / 2, cy - bh / 2],
      [cx, cy - bh / 2 - s * 0.26],
    ],
    WHITE,
  );
  fillCircle(cx, cy - bh * 0.08, s * 0.09, NAVY);
}
function iconChip(cx: number, cy: number, s: number): void {
  const w = s * 0.56;
  const pin = s * 0.09;
  const gap = s * 0.16;
  fillRect(Math.round(cx - w / 2), Math.round(cy - w / 2), Math.round(w), Math.round(w), [15, 23, 42]);
  for (let i = -1; i <= 1; i++) {
    const off = i * gap;
    fillRect(Math.round(cx + off - pin / 2), Math.round(cy - w / 2 - pin), Math.round(pin), Math.round(pin), WHITE);
    fillRect(Math.round(cx + off - pin / 2), Math.round(cy + w / 2), Math.round(pin), Math.round(pin), WHITE);
    fillRect(Math.round(cx - w / 2 - pin), Math.round(cy + off - pin / 2), Math.round(pin), Math.round(pin), WHITE);
    fillRect(Math.round(cx + w / 2), Math.round(cy + off - pin / 2), Math.round(pin), Math.round(pin), WHITE);
  }
  fillRect(Math.round(cx - w * 0.2), Math.round(cy - w * 0.2), Math.round(w * 0.4), Math.round(w * 0.4), WHITE);
}
function iconBuilding(cx: number, cy: number, s: number): void {
  const w = s * 0.52;
  const h = s * 0.66;
  const x0 = Math.round(cx - w / 2);
  const y0 = Math.round(cy - h / 2);
  fillRect(x0, y0, Math.round(w), Math.round(h), WHITE);
  // windows
  const win = Math.round(s * 0.09);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 2; c++) {
      fillRect(x0 + Math.round(w * 0.2) + c * Math.round(w * 0.42), y0 + Math.round(h * 0.16) + r * Math.round(h * 0.28), win, win, NAVY);
    }
  }
  // crack + rubble
  thickLine(cx - w * 0.1, y0 + h * 0.1, cx + w * 0.22, y0 + h * 0.55, 3, NAVY);
  thickLine(cx + w * 0.22, y0 + h * 0.55, cx - w * 0.05, y0 + h * 0.85, 3, NAVY);
  fillPoly(
    [
      [cx - w * 0.5, cy + h / 2],
      [cx - w * 0.2, cy + h / 2 - s * 0.08],
      [cx + w * 0.1, cy + h / 2],
    ],
    GOLD,
  );
}
const ICONS = [iconBurst, iconShield, iconCircles, iconRocket, iconChip, iconBuilding];

// ---- PNG encoder (RGB, 8-bit, zlib) ----
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(b: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = CRC_TABLE[(c ^ b[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}
function encodePNG(): Uint8Array {
  const sig = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = new Uint8Array(13);
  const iv = new DataView(ihdr.buffer);
  iv.setUint32(0, W);
  iv.setUint32(4, H);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type RGB
  const raw = new Uint8Array((W * 3 + 1) * H);
  for (let y = 0; y < H; y++) {
    raw[y * (W * 3 + 1)] = 0; // filter: none
    raw.set(buf.subarray(y * W * 3, (y + 1) * W * 3), y * (W * 3 + 1) + 1);
  }
  const idat = deflateSync(raw, { level: 9 });
  const parts = [sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', new Uint8Array(0))];
  const total = parts.reduce((a, p) => a + p.length, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

// ---- draw the poster ----
fillAll(PAPER);
// masthead
fillRect(0, 0, W, 140, NAVY);
fillRect(0, 140, W, 4, GOLD);
stampCentred('hdr-date', 16, WHITE);
stampCentred('hdr-sub', 106, GOLD);

// six panels: 2 cols x 3 rows, 488x268, 16px margins, 12px gutters
const PW = 488;
const PH = 268;
for (let i = 0; i < 6; i++) {
  const col = i % 2;
  const row = Math.floor(i / 2);
  const px = 16 + col * (PW + 16);
  const py = 156 + row * (PH + 12);
  const accent = ACCENTS[i]!;
  fillRect(px, py, PW, PH, WHITE);
  // border
  fillRect(px, py, PW, 2, PANEL_LINE);
  fillRect(px, py + PH - 2, PW, 2, PANEL_LINE);
  fillRect(px, py, 2, PH, PANEL_LINE);
  fillRect(px + PW - 2, py, 2, PH, PANEL_LINE);
  // accent top bar
  fillRect(px, py, PW, 5, accent);
  // icon square
  const ix = px + 16;
  const iy = py + 18;
  fillRect(ix, iy, 64, 64, accent);
  ICONS[i]!(ix + 32, iy + 32, 40);
  // kicker, vertically centred with the icon
  stamp(`k${i + 1}`, ix + 80, iy + 20, accent);
  // headline + summary, full width
  stamp(`h${i + 1}`, px + 16, py + 90, INK);
  stamp(`s${i + 1}`, px + 16, py + 178, BODY);
}
// footer
stampCentred('footer', 996, FOOT);

// ---- write it ----
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
mkdirSync(outDir, { recursive: true });
const png = encodePNG();
writeFileSync(join(outDir, 'entry.png'), png);
console.log(`wrote entry.png ${png.length} bytes (${W}x${H})`);
