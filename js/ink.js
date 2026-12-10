/**
 * Hand-inked drawing. Outlines are seeded per object so they stay still,
 * but the pen does not hit the same point twice. No per-frame allocations.
 */

import { CHUNK, CRATE_COLOR } from "./content.js";
import { TAU } from "./math.js";

export const INK = "#2a2118";
export const PAPER = "#f4efe4";
export const FIELD = "#d8c4a2";
export const FIELD_DARK = "#c6ae86";
export const FIELD_LIGHT = "#e4d2ad";
export const OUTER = "#c2a67e";

const PLANE = new Float32Array([
  24, 0, 16, 2.2, 8, 3.5, 2, 4.4,
  -2, 8, -6, 15, -10.5, 19.5, -16, 16.4,
  -12, 8, -8, 4.6, -13, 3.3, -17, 6,
  -21.2, 8.3, -18.6, 1.7, -23, 0, -18.6, -1.7,
  -21.2, -8.3, -17, -6, -13, -3.3, -8, -4.6,
  -12, -8, -16, -16.4, -10.5, -19.5, -6, -15,
  -2, -8, 2, -4.4, 8, -3.5, 16, -2.2,
]);
const PLANE_N = PLANE.length / 2;
const PTS = new Float32Array(PLANE.length);
const LOOP = new Float32Array(160);

export function hash(n) {
  n = n | 0;
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function smoothClosed(ctx, pts, n) {
  const last = n - 1;
  ctx.beginPath();
  ctx.moveTo((pts[last * 2] + pts[0]) * 0.5, (pts[last * 2 + 1] + pts[1]) * 0.5);
  for (let i = 0; i < n; i++) {
    const x = pts[i * 2];
    const y = pts[i * 2 + 1];
    const j = (i + 1) % n;
    const nx = pts[j * 2];
    const ny = pts[j * 2 + 1];
    ctx.quadraticCurveTo(x, y, (x + nx) * 0.5, (y + ny) * 0.5);
  }
  ctx.closePath();
}

function loopInto(cx, cy, rx, ry, rot, seed, steps, wobble) {
  const n = steps;
  const co = Math.cos(rot);
  const si = Math.sin(rot);
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TAU;
    const jx = (hash(seed + k * 13) - 0.5) * wobble;
    const jy = (hash(seed + k * 29 + 1) - 0.5) * wobble;
    const px = Math.cos(a) * rx + jx;
    const py = Math.sin(a) * ry + jy;
    LOOP[k * 2] = cx + px * co - py * si;
    LOOP[k * 2 + 1] = cy + px * si + py * co;
  }
  return n;
}

function traceLoop(ctx, cx, cy, rx, ry, rot, seed, steps, wobble) {
  const n = loopInto(cx, cy, rx, ry, rot, seed, steps, wobble);
  smoothClosed(ctx, LOOP, n);
}

export function makePaperTile() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const g = c.getContext("2d");
  for (let i = 0; i < 820; i++) {
    const x = hash(i * 17) * 256;
    const y = hash(i * 29 + 3) * 256;
    const a = 0.04 + hash(i * 7) * 0.1;
    g.fillStyle = hash(i * 3) > 0.42 ? "rgba(42,33,24," + a + ")" : "rgba(255,248,236," + (a * 0.7) + ")";
    const w = hash(i * 11) > 0.84 ? 2 : 1;
    const h = hash(i * 13) > 0.78 ? 2 : 1;
    g.fillRect(x, y, w, h);
  }
  g.strokeStyle = "rgba(42,33,24,0.09)";
  g.lineWidth = 1;
  g.lineCap = "round";
  for (let i = 0; i < 28; i++) {
    const x = hash(i * 19 + 8) * 256;
    const y = hash(i * 23 + 2) * 256;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + 3 + hash(i + 4) * 9, y + (hash(i + 6) - 0.5) * 4);
    g.stroke();
  }
  return c;
}

/** Muted pond wash, still inside the warm paper palette. */
const WATER = "#b3b49a";
const WATER_INK = "rgba(62,72,58,0.62)";
const TREE = "#a19260";
const ROOF = "#b0805c";

function h2(i, j, k) {
  return hash(Math.imul(i | 0, 73856093) ^ Math.imul(j | 0, 19349663) ^ Math.imul(k | 0, 83492791));
}

function seedOf(i, j, k) {
  return (h2(i, j, k) * 1e6) | 0;
}

const LAKE = { on: false, x: 0, y: 0, rx: 0, ry: 0, rot: 0 };

/** Lake for chunk (i, j) in chunk-local units, written into LAKE. */
function lakeOf(i, j) {
  LAKE.on = h2(i, j, 20) < 0.16 && !(i === 0 && j === 0);
  if (!LAKE.on) return LAKE;
  LAKE.x = 330 + h2(i, j, 23) * 364;
  LAKE.y = 330 + h2(i, j, 24) * 364;
  LAKE.rx = 130 + h2(i, j, 25) * 110;
  LAKE.ry = 85 + h2(i, j, 26) * 70;
  LAKE.rot = h2(i, j, 27) * Math.PI;
  return LAKE;
}

function inLake(lake, x, y, pad) {
  if (!lake.on) return false;
  const dx = x - lake.x;
  const dy = y - lake.y;
  const co = Math.cos(lake.rot);
  const si = Math.sin(lake.rot);
  const lx = (dx * co + dy * si) / (lake.rx + pad);
  const ly = (-dx * si + dy * co) / (lake.ry + pad);
  return lx * lx + ly * ly < 1;
}

function nodeX(i, j) {
  return 220 + h2(i, j, 30) * 584;
}

function nodeY(i, j) {
  return 220 + h2(i, j, 31) * 584;
}

function hasLake(i, j) {
  return h2(i, j, 20) < 0.16 && !(i === 0 && j === 0);
}

/** Sector names read like a pilot's chart: E3 N2. Home is chunk (0, 0). */
const NAMES = new Map();

export function sectorName(i, j) {
  const key = i * 100003 + j;
  let name = NAMES.get(key);
  if (name) return name;
  if (i === 0 && j === 0) name = "Home";
  else name = (i >= 0 ? "E" + i : "W" + -i) + " " + (j <= 0 ? "N" + -j : "S" + j);
  // Bounded so a long flight cannot grow it forever.
  if (NAMES.size > 256) NAMES.clear();
  NAMES.set(key, name);
  return name;
}

function patches(ctx, i, j, ox, oy) {
  for (let b = 0; b < 3; b++) {
    const x = ox + 80 + h2(i, j, 10 + b) * 864;
    const y = oy + 80 + h2(i, j, 13 + b) * 864;
    const rx = 110 + h2(i, j, 16 + b) * 200;
    const ry = 70 + h2(i, j, 19 + b * 7) * 140;
    traceLoop(ctx, x, y, rx, ry, h2(i, j, 40 + b) * Math.PI, seedOf(i, j, 50 + b), 16, 16);
    ctx.fillStyle = h2(i, j, 60 + b) > 0.5 ? FIELD_DARK : FIELD_LIGHT;
    ctx.fill();
  }
  const lake = lakeOf(i, j);
  if (lake.on) {
    const seed = seedOf(i, j, 70);
    traceLoop(ctx, ox + lake.x, oy + lake.y, lake.rx, lake.ry, lake.rot, seed, 22, 26);
    ctx.fillStyle = WATER;
    ctx.fill();
    ctx.strokeStyle = WATER_INK;
    ctx.lineWidth = 2.2;
    ctx.stroke();
    traceLoop(ctx, ox + lake.x, oy + lake.y, lake.rx * 0.8, lake.ry * 0.76, lake.rot + 0.05, seed + 7, 18, 20);
    ctx.strokeStyle = "rgba(62,72,58,0.28)";
    ctx.lineWidth = 1.3;
    ctx.setLineDash([12, 10]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = "rgba(244,239,228,0.7)";
    ctx.lineWidth = 1.6;
    for (let r = 0; r < 3; r++) {
      const x = ox + lake.x + (h2(i, j, 71 + r) - 0.5) * lake.rx;
      const y = oy + lake.y + (h2(i, j, 74 + r) - 0.5) * lake.ry * 0.8;
      ctx.beginPath();
      ctx.moveTo(x - 14, y);
      ctx.quadraticCurveTo(x - 7, y - 4, x, y);
      ctx.quadraticCurveTo(x + 7, y + 4, x + 14, y);
      ctx.stroke();
    }
    return;
  }
  const kind = h2(i, j, 21);
  if (kind < 0.26) {
    // Contoured hill.
    const x = ox + 260 + h2(i, j, 80) * 504;
    const y = oy + 260 + h2(i, j, 81) * 504;
    const r0 = 90 + h2(i, j, 82) * 90;
    ctx.strokeStyle = "rgba(74,58,36,0.34)";
    ctx.lineWidth = 1.5;
    for (let k = 0; k < 4; k++) {
      const s = 1 - k * 0.24;
      traceLoop(ctx, x + k * 6, y - k * 5, r0 * 1.3 * s, r0 * s, 0.4, seedOf(i, j, 83 + k), 18, 14 * s);
      ctx.stroke();
    }
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let k = 0; k < 9; k++) {
      const a = 0.4 + k * 0.17;
      const hx = x + Math.cos(a) * r0 * 1.15;
      const hy = y + Math.sin(a) * r0 * 0.9;
      ctx.moveTo(hx, hy);
      ctx.lineTo(hx + 7, hy + 9);
    }
    ctx.stroke();
  } else if (kind < 0.52) {
    // Hatched farm plots.
    const x = ox + 300 + h2(i, j, 90) * 424;
    const y = oy + 300 + h2(i, j, 91) * 424;
    const rot = (h2(i, j, 92) - 0.5) * 0.9;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    for (let k = 0; k < 4; k++) {
      const px = (k & 1) * 132 - 132;
      const py = (k >> 1) * 100 - 100;
      const w = 124 - h2(i, j, 93 + k) * 18;
      const hgt = 92 - h2(i, j, 97 + k) * 14;
      ctx.beginPath();
      ctx.moveTo(px + 1, py);
      ctx.lineTo(px + w, py + 2);
      ctx.lineTo(px + w - 2, py + hgt);
      ctx.lineTo(px, py + hgt - 1);
      ctx.closePath();
      ctx.fillStyle = k % 3 === 0 ? FIELD_LIGHT : "#cfb990";
      ctx.fill();
      ctx.strokeStyle = "rgba(42,33,24,0.32)";
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.strokeStyle = "rgba(74,58,36,0.24)";
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      if (k % 2 === 0) {
        for (let r = 12; r < hgt - 4; r += 11) {
          ctx.moveTo(px + 6, py + r);
          ctx.lineTo(px + w - 6, py + r + 1.5);
        }
      } else {
        for (let r = 12; r < w - 4; r += 13) {
          ctx.moveTo(px + r, py + 6);
          ctx.lineTo(px + r + 1.5, py + hgt - 6);
        }
      }
      ctx.stroke();
    }
    ctx.restore();
  }
}

function roadTo(ctx, ax, ay, bx, by, bow) {
  const mx = (ax + bx) * 0.5;
  const my = (ay + by) * 0.5;
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy) || 1;
  const cx = mx - (dy / len) * bow;
  const cy = my + (dx / len) * bow;
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.quadraticCurveTo(cx, cy, bx, by);
}

function roads(ctx, i, j, ox, oy) {
  if (hasLake(i, j)) return;
  const ax = ox + nodeX(i, j);
  const ay = oy + nodeY(i, j);
  for (let d = 0; d < 2; d++) {
    if (h2(i, j, 32 + d) > 0.52) continue;
    const ni = d === 0 ? i + 1 : i;
    const nj = d === 0 ? j : j + 1;
    if (hasLake(ni, nj)) continue;
    const bx = ox + (ni - i) * CHUNK + nodeX(ni, nj);
    const by = oy + (nj - j) * CHUNK + nodeY(ni, nj);
    const bow = (h2(i, j, 34 + d) - 0.5) * 300;
    roadTo(ctx, ax, ay, bx, by, bow);
    ctx.strokeStyle = "rgba(42,33,24,0.36)";
    ctx.lineWidth = 13;
    ctx.stroke();
    ctx.strokeStyle = "#e8d8b4";
    ctx.lineWidth = 9.5;
    ctx.stroke();
    ctx.strokeStyle = "rgba(42,33,24,0.26)";
    ctx.lineWidth = 1.3;
    ctx.setLineDash([10, 13]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function tuft(ctx, x, y, rot) {
  // Local (lx, ly) maps to (x + lx*co - ly*si, y + lx*si + ly*co).
  const co = Math.cos(rot);
  const si = Math.sin(rot);
  const ax = x - 3 * si;
  const ay = y + 3 * co;
  ctx.moveTo(ax, ay);
  ctx.quadraticCurveTo(x - 2 * co + 5 * si, y - 2 * si - 5 * co, x - 1.2 * co + 11 * si, y - 1.2 * si - 11 * co);
  ctx.moveTo(ax, ay);
  ctx.quadraticCurveTo(x + 1.5 * co + 7 * si, y + 1.5 * si - 7 * co, x + 4 * co + 10 * si, y + 4 * si - 10 * co);
}

function details(ctx, i, j, ox, oy) {
  const lake = lakeOf(i, j);
  ctx.strokeStyle = "rgba(74,58,36,0.5)";
  ctx.lineWidth = 1.55;
  ctx.beginPath();
  for (let t = 0; t < 8; t++) {
    const x = 30 + h2(i, j, 100 + t) * 964;
    const y = 30 + h2(i, j, 110 + t) * 964;
    if (inLake(lake, x, y, 12)) continue;
    tuft(ctx, ox + x, oy + y, h2(i, j, 120 + t) * TAU);
  }
  ctx.stroke();

  const clusters = (h2(i, j, 130) * 4) | 0;
  for (let k = 0; k < clusters; k++) {
    const cx = 120 + h2(i, j, 131 + k) * 784;
    const cy = 120 + h2(i, j, 135 + k) * 784;
    if (inLake(lake, cx, cy, 70)) continue;
    const n = 3 + ((h2(i, j, 139 + k) * 4) | 0);
    for (let t = 0; t < n; t++) {
      const a = h2(i, j, 150 + k * 9 + t) * TAU;
      const rr = 14 + h2(i, j, 190 + k * 9 + t) * 34;
      const x = ox + cx + Math.cos(a) * rr;
      const y = oy + cy + Math.sin(a) * rr;
      const r = 9 + h2(i, j, 230 + k * 9 + t) * 7;
      const seed = seedOf(i, j, 270 + k * 9 + t);
      traceLoop(ctx, x + 4, y + 5, r, r * 0.8, 0, seed, 9, r * 0.3);
      ctx.fillStyle = "rgba(42,33,24,0.13)";
      ctx.fill();
      traceLoop(ctx, x, y, r, r * 0.92, 0, seed + 3, 9, r * 0.42);
      ctx.fillStyle = TREE;
      ctx.fill();
      ctx.strokeStyle = "rgba(42,33,24,0.55)";
      ctx.lineWidth = 1.3;
      ctx.stroke();
    }
  }

  if (!lake.on && h2(i, j, 40) < 0.16 && !(i === 0 && j === 0)) {
    const vx = ox + nodeX(i, j);
    const vy = oy + nodeY(i, j);
    const n = 3 + ((h2(i, j, 41) * 3) | 0);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * TAU + h2(i, j, 42 + k) * 0.8;
      const x = vx + Math.cos(a) * (38 + h2(i, j, 48 + k) * 26);
      const y = vy + Math.sin(a) * (30 + h2(i, j, 54 + k) * 22);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate((h2(i, j, 60 + k) - 0.5) * 1.2);
      ctx.fillStyle = "rgba(42,33,24,0.14)";
      ctx.fillRect(-9, -5, 22, 16);
      ctx.beginPath();
      ctx.moveTo(-12, -8);
      ctx.lineTo(11, -7.4);
      ctx.lineTo(10.6, 7.8);
      ctx.lineTo(-11.6, 7.2);
      ctx.closePath();
      ctx.fillStyle = PAPER;
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-12, -8);
      ctx.lineTo(11, -7.4);
      ctx.lineTo(10.8, 0);
      ctx.lineTo(-11.8, -0.4);
      ctx.closePath();
      ctx.fillStyle = ROOF;
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-12, -8);
      ctx.lineTo(11, -7.4);
      ctx.lineTo(10.6, 7.8);
      ctx.lineTo(-11.6, 7.2);
      ctx.closePath();
      ctx.moveTo(-11.8, -0.2);
      ctx.lineTo(10.8, 0.2);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.restore();
    }
  }
}

function gridAndLabel(ctx, i, j, ox, oy) {
  ctx.strokeStyle = "rgba(42,33,24,0.14)";
  ctx.lineWidth = 1.4;
  ctx.setLineDash([7, 17]);
  ctx.beginPath();
  const bx = (h2(i, j, 300) - 0.5) * 10;
  const by = (h2(i, j, 301) - 0.5) * 10;
  ctx.moveTo(ox, oy);
  ctx.quadraticCurveTo(ox + CHUNK * 0.5, oy + by, ox + CHUNK, oy);
  ctx.moveTo(ox, oy);
  ctx.quadraticCurveTo(ox + bx, oy + CHUNK * 0.5, ox, oy + CHUNK);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = "rgba(42,33,24,0.4)";
  ctx.save();
  ctx.translate(ox + 22, oy + 30);
  ctx.rotate((h2(i, j, 302) - 0.5) * 0.12);
  ctx.fillText(sectorName(i, j), 0, 0);
  ctx.restore();
}

/** Hand-inked compass rose at Home, the chunk corner the first sortie starts over. */
function homeRose(ctx, x, y) {
  traceLoop(ctx, x, y, 86, 84, 0, 501, 30, 6);
  ctx.fillStyle = "rgba(244,239,228,0.45)";
  ctx.fill();
  ctx.strokeStyle = "rgba(42,33,24,0.55)";
  ctx.lineWidth = 2;
  ctx.stroke();
  traceLoop(ctx, x, y, 66, 65, 0, 507, 26, 5);
  ctx.strokeStyle = "rgba(42,33,24,0.3)";
  ctx.lineWidth = 1.2;
  ctx.stroke();
  for (let k = 0; k < 8; k++) {
    const a = -Math.PI / 2 + k * (Math.PI / 4);
    const long = k % 2 === 0 ? 74 : 40;
    const side = k % 2 === 0 ? 12 : 8;
    const tx = x + Math.cos(a) * long;
    const ty = y + Math.sin(a) * long;
    const lx = x + Math.cos(a - Math.PI / 2) * side;
    const ly = y + Math.sin(a - Math.PI / 2) * side;
    const rx = x + Math.cos(a + Math.PI / 2) * side;
    const ry = y + Math.sin(a + Math.PI / 2) * side;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(lx, ly);
    ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fillStyle = k === 0 ? "#7a341c" : "rgba(42,33,24,0.7)";
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(rx, ry);
    ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fillStyle = PAPER;
    ctx.fill();
    ctx.strokeStyle = "rgba(42,33,24,0.7)";
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  ctx.fillStyle = "rgba(42,33,24,0.72)";
  ctx.fillText("N", x - 5, y - 100);
}

/**
 * The endless ground. The caller sets the transform so (0, 0) is the screen
 * centre. gx, gy is the ground camera in absolute ground units (doubles);
 * every coordinate drawn is relative to it, so it stays small and steady
 * however far from Home the player flies. Each chunk is seeded by its index,
 * so the same place always looks the same and nothing is stored.
 */
export function paintGround(ctx, paper, gx, gy, halfW, halfH) {
  ctx.fillStyle = FIELD;
  ctx.fillRect(-halfW, -halfH, halfW * 2, halfH * 2);
  const i0 = Math.floor((gx - halfW) / CHUNK) - 1;
  const i1 = Math.floor((gx + halfW) / CHUNK) + 1;
  const j0 = Math.floor((gy - halfH) / CHUNK) - 1;
  const j1 = Math.floor((gy + halfH) / CHUNK) + 1;
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) patches(ctx, i, j, i * CHUNK - gx, j * CHUNK - gy);
  }
  if (paper) {
    const tile = 256;
    const tx0 = Math.floor((gx - halfW) / tile) * tile;
    const ty0 = Math.floor((gy - halfH) / tile) * tile;
    ctx.save();
    ctx.globalAlpha = 0.5;
    for (let x = tx0; x < gx + halfW; x += tile) {
      for (let y = ty0; y < gy + halfH; y += tile) ctx.drawImage(paper, x - gx, y - gy);
    }
    ctx.restore();
  }
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) roads(ctx, i, j, i * CHUNK - gx, j * CHUNK - gy);
  }
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) details(ctx, i, j, i * CHUNK - gx, j * CHUNK - gy);
  }
  ctx.font = "700 22px Kalam, cursive";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) gridAndLabel(ctx, i, j, i * CHUNK - gx, j * CHUNK - gy);
  }
  if (i0 <= 0 && i1 >= 0 && j0 <= 0 && j1 >= 0) homeRose(ctx, -gx, -gy);
}

export function paintCloud(ctx, c, i, shadow) {
  if (shadow) {
    traceLoop(ctx, c.x + 12, c.y + 14, c.rx * 0.9, c.ry * 0.86, c.rot, 220 + i, 14, 12);
    ctx.fillStyle = "rgba(42,33,24,0.07)";
    ctx.fill();
    return;
  }
  for (let b = 0; b < 5; b++) {
    const ox = (hash(i * 40 + b * 7) - 0.5) * c.rx * 0.95;
    const oy = (hash(i * 40 + b * 11 + 2) - 0.5) * c.ry * 0.8;
    const rx = c.rx * (0.28 + hash(i * 3 + b) * 0.42);
    const ry = c.ry * (0.32 + hash(i * 5 + b) * 0.45);
    traceLoop(ctx, c.x + ox, c.y + oy, rx, ry, c.rot + b, 90 + i * 17 + b, 8, Math.min(rx, ry) * 0.48);
    ctx.fillStyle = b === 0 ? "rgba(246,239,226,0.82)" : "rgba(255,251,244,0.55)";
    ctx.fill();
    if (b === 0 || b === 2) {
      ctx.strokeStyle = "rgba(90,68,44,0.33)";
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  }
  ctx.strokeStyle = "rgba(90,68,44,0.4)";
  ctx.lineWidth = 1.25;
  ctx.lineCap = "round";
  for (let t = 0; t < 9; t++) {
    const a = hash(i * 23 + t * 5) * TAU;
    const r0 = (c.rx + c.ry) * 0.28 * (0.7 + hash(i + t));
    const x0 = c.x + Math.cos(a) * r0 * 1.6;
    const y0 = c.y + Math.sin(a) * r0;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x0 + Math.cos(a) * (5 + hash(t + i) * 7), y0 + Math.sin(a) * (4 + hash(t + 3) * 6));
    ctx.stroke();
  }
}

export function paintMine(ctx, m, armed, blink) {
  const r = armed ? 7.2 : 5.4;
  traceLoop(ctx, m.x, m.y, r, r * 0.92, 0, m.owner * 5 + 2, 10, 1.7);
  ctx.fillStyle = armed ? "#3a342c" : "#6b4428";
  ctx.fill();
  ctx.strokeStyle = PAPER;
  ctx.lineWidth = 1.35;
  ctx.stroke();
  if (armed && blink) {
    ctx.fillStyle = "#c2452d";
    ctx.beginPath();
    ctx.arc(m.x + 0.4, m.y - 0.3, 1.25, 0, TAU);
    ctx.fill();
  }
}

function crateBox(ctx, x, y, seed) {
  const h = 11;
  const n = 12;
  for (let i = 0; i < n; i++) {
    const t = i / n;
    let px;
    let py;
    if (t < 0.25) {
      const u = t / 0.25;
      px = -h + u * h * 2;
      py = -h;
    } else if (t < 0.5) {
      const u = (t - 0.25) / 0.25;
      px = h;
      py = -h + u * h * 2;
    } else if (t < 0.75) {
      const u = (t - 0.5) / 0.25;
      px = h - u * h * 2;
      py = h;
    } else {
      const u = (t - 0.75) / 0.25;
      px = -h;
      py = h - u * h * 2;
    }
    LOOP[i * 2] = x + px + (hash(seed + i * 5) - 0.5) * 2;
    LOOP[i * 2 + 1] = y + py + (hash(seed + i * 9 + 1) - 0.5) * 2;
  }
  smoothClosed(ctx, LOOP, n);
}

function crateIcon(ctx, type, x, y) {
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = 1.7;
  const j = (n) => (hash(type * 20 + n) - 0.5) * 1.4;
  if (type === 1) {
    ctx.beginPath();
    ctx.moveTo(x - 6 + j(1), y - 1);
    ctx.quadraticCurveTo(x + j(2), y - 6, x + 6 + j(3), y - 1);
    ctx.moveTo(x - 6 + j(4), y + 3);
    ctx.quadraticCurveTo(x + j(5), y - 2, x + 6 + j(6), y + 3);
    ctx.stroke();
  } else if (type === 2) {
    ctx.beginPath();
    ctx.moveTo(x + j(1), y - 7);
    ctx.lineTo(x + 4 + j(2), y + 4);
    ctx.lineTo(x + j(3), y + 1.5);
    ctx.lineTo(x - 4 + j(4), y + 5);
    ctx.closePath();
    ctx.fill();
  } else if (type === 3) {
    ctx.beginPath();
    ctx.moveTo(x - 7, y + j(1));
    ctx.quadraticCurveTo(x, y - 2 + j(2), x + 7, y + j(3));
    ctx.lineWidth = 3.2;
    ctx.stroke();
  } else if (type === 4) {
    ctx.beginPath();
    ctx.arc(x - 4 + j(1), y - 2, 2.1, 0, TAU);
    ctx.arc(x + 3, y - 3 + j(2), 1.8, 0, TAU);
    ctx.arc(x + j(3), y + 3, 2.2, 0, TAU);
    ctx.fill();
  } else if (type === 5) {
    traceLoop(ctx, x, y, 5, 4.6, 0, type * 8, 8, 1.2);
    ctx.fill();
    ctx.fillStyle = PAPER;
    ctx.beginPath();
    ctx.arc(x + 0.3, y - 0.2, 1.7, 0, TAU);
    ctx.fill();
  } else if (type === 6) {
    traceLoop(ctx, x, y, 6, 5.6, 0, 16, 9, 1.3);
    ctx.lineWidth = 1.7;
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(x - 6, y - 2 + j(1));
    ctx.lineTo(x + 1, y - 2);
    ctx.lineTo(x + 1, y - 6);
    ctx.lineTo(x + 7 + j(2), y + j(3));
    ctx.lineTo(x + 1, y + 6);
    ctx.lineTo(x + 1, y + 2);
    ctx.lineTo(x - 6 + j(4), y + 3);
    ctx.closePath();
    ctx.fill();
  }
}

export function paintCrate(ctx, c, y) {
  const col = CRATE_COLOR[c.type] || INK;
  traceLoop(ctx, c.x, c.y + 11, 10, 3.6, 0, c.type * 4, 8, 1.5);
  ctx.fillStyle = "rgba(42,33,24,0.14)";
  ctx.fill();
  crateBox(ctx, c.x, y, c.type * 13 + 4);
  ctx.fillStyle = PAPER;
  ctx.fill();
  ctx.lineWidth = 1.7;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.fillStyle = col;
  ctx.strokeStyle = col;
  crateIcon(ctx, c.type, c.x, y - 1);
  const u = c.life / c.max;
  const w = 15 * (u < 0 ? 0 : u > 1 ? 1 : u);
  ctx.strokeStyle = col;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(c.x - 7, y + 8);
  ctx.lineTo(c.x - 7 + w, y + 8.5);
  ctx.stroke();
}

function layoutPlane(id) {
  for (let i = 0; i < PLANE_N; i++) {
    const x = PLANE[i * 2];
    const y = PLANE[i * 2 + 1];
    const amp = 0.4 + Math.min(1.15, Math.abs(y) * 0.06);
    PTS[i * 2] = x + (hash(id * 131 + i * 17) - 0.5) * amp * 2;
    PTS[i * 2 + 1] = y + (hash(id * 89 + i * 29 + 4) - 0.5) * amp * 2;
  }
}

function noseArt(ctx, p) {
  const id = p.id | 0;
  ctx.save();
  ctx.translate(2.5, -6.2);
  ctx.rotate((hash(id + 8) - 0.5) * 0.4);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = 1.15;
  let k = (p.mark | 0) % 6;
  if (k < 0) k += 6;
  if (k === 0) {
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + i * 1.256 + (hash(id + i) - 0.5) * 0.25;
      const r = 2.4 + hash(id + i + 3) * 1.5;
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.stroke();
  } else if (k === 1) {
    ctx.beginPath();
    ctx.arc(0.4, 0, 3, 0.7, 5.3);
    ctx.stroke();
  } else if (k === 2) {
    ctx.beginPath();
    ctx.moveTo(0, 1.7);
    ctx.bezierCurveTo(-3.3, -0.6, -1.3, -3.3, 0, -1.1);
    ctx.bezierCurveTo(1.5, -3.4, 3.4, -0.5, 0, 1.7);
    ctx.fill();
  } else if (k === 3) {
    ctx.beginPath();
    ctx.moveTo(-3, 0.2);
    ctx.quadraticCurveTo(0, -2.5, 2.6, 0);
    ctx.quadraticCurveTo(0, 2.3, -3, 0.2);
    ctx.lineTo(4.2, -1.5);
    ctx.lineTo(4, 1.6);
    ctx.closePath();
    ctx.fill();
  } else if (k === 4) {
    ctx.beginPath();
    ctx.arc(0.2, 0.1, 1.3, Math.PI, 5.4);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-0.2, 0.2, 2.5, 1.2, 4.6);
    ctx.stroke();
  } else {
    for (let i = 0; i < 4; i++) {
      const a = i * 1.57 + hash(id + i);
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * 1.6, Math.sin(a) * 1.6, 1.5, 0.8, a, 0, TAU);
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function paintInkPlane(ctx, p, time, reduced) {
  const id = p.id | 0;
  const alpha = ctx.globalAlpha;
  layoutPlane(id);

  ctx.save();
  ctx.translate(7 + p.bank * 10, 11);
  ctx.scale(1, 0.68);
  ctx.fillStyle = "rgba(42,33,24,0.16)";
  smoothClosed(ctx, PTS, PLANE_N);
  ctx.fill();
  ctx.restore();

  if (p.burning || p.overT > 0) {
    ctx.fillStyle = p.overT > 0 ? "#b36a12" : "#c2452d";
    const extra = p.burning ? 18 : 0;
    ctx.beginPath();
    ctx.moveTo(-16, 0);
    ctx.quadraticCurveTo(-22, 2, -27 - extra, 3.2);
    ctx.lineTo(-21, 0.2);
    ctx.quadraticCurveTo(-22, -2, -27 - extra, -3.4);
    ctx.closePath();
    ctx.fill();
  }

  ctx.save();
  ctx.transform(1, 0, p.bank * 0.5, 1, 0, 0);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  smoothClosed(ctx, PTS, PLANE_N);
  ctx.lineWidth = 3.1;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.fillStyle = p.color;
  ctx.fill();
  if ((p.armorTier | 0) >= 3) {
    smoothClosed(ctx, PTS, PLANE_N);
    ctx.lineWidth = 5.6;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.lineWidth = 2.1;
    ctx.strokeStyle = PAPER;
    ctx.stroke();
  }

  ctx.save();
  ctx.translate(1.3, 0.7);
  smoothClosed(ctx, PTS, PLANE_N);
  ctx.globalAlpha = alpha * 0.55;
  ctx.lineWidth = 1.35;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.restore();

  ctx.globalAlpha = alpha * 0.8;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-1, 4.5);
  ctx.quadraticCurveTo(-7, 11, -12, 15.5);
  ctx.moveTo(-1, -4.5);
  ctx.quadraticCurveTo(-7, -11, -12, -15.5);
  ctx.stroke();

  ctx.globalAlpha = alpha * 0.4;
  for (let i = 0; i < 3; i++) {
    const y = 8 + i * 2.6;
    ctx.beginPath();
    ctx.moveTo(-3 - i, y);
    ctx.lineTo(-8 - i * 0.6, y + 2.4);
    ctx.stroke();
  }

  ctx.globalAlpha = alpha;
  ctx.fillStyle = INK;
  for (let i = 0; i < 5; i++) {
    const x = 11 - i * 5.4 + (hash(id * 3 + i) - 0.5) * 1.5;
    const y = (hash(id * 7 + i + 2) - 0.5) * 1.2;
    ctx.beginPath();
    ctx.arc(x, y, 0.85, 0, TAU);
    ctx.fill();
  }

  traceLoop(ctx, 6.4, 0, 4.3, 2.55, 0, id * 11 + 1, 8, 0.7);
  ctx.fillStyle = p.accent;
  ctx.fill();
  ctx.lineWidth = 1.15;
  ctx.strokeStyle = p.trim || INK;
  ctx.stroke();

  ctx.strokeStyle = p.trim || INK;
  ctx.fillStyle = p.trim || INK;
  noseArt(ctx, p);

  ctx.strokeStyle = p.trim || INK;
  ctx.lineWidth = 1.4;
  if (reduced) {
    ctx.beginPath();
    ctx.moveTo(16, -0.6);
    ctx.lineTo(27, 0.8);
    ctx.stroke();
  } else {
    const spin = time * 22 + id;
    const lenA = 6.4 + hash(id) * 1.6;
    const lenB = 5.6 + hash(id + 2) * 1.7;
    ctx.beginPath();
    ctx.moveTo(19.5, 0);
    ctx.lineTo(19.5 + Math.cos(spin) * lenA, Math.sin(spin) * lenA);
    ctx.moveTo(19.5, 0);
    ctx.lineTo(19.5 + Math.cos(spin + Math.PI + 0.08) * lenB, Math.sin(spin + Math.PI) * lenB);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(19.6, 0, 1.25, 0, TAU);
  ctx.fill();

  if (p.hitFlash > 0) {
    smoothClosed(ctx, PTS, PLANE_N);
    ctx.strokeStyle = "#fff6e8";
    ctx.lineWidth = 2.2;
    ctx.stroke();
  }

  if (p.flash > 0) {
    const flare = 1 + (p.gunsTier || 0) * 0.5;
    ctx.fillStyle = PAPER;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(23, 0);
    ctx.lineTo(23 + 12 * flare, 3.6 * flare);
    ctx.lineTo(23 + 6 * flare, 0.3);
    ctx.lineTo(23 + 11 * flare, -3.8 * flare);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  if (p.isPlayer) {
    ctx.strokeStyle = PAPER;
    ctx.lineWidth = 1.6;
    ctx.lineCap = "round";
    for (let i = 0; i < 4; i++) {
      const a0 = i * 1.57 + 0.35 + hash(id + i) * 0.2;
      ctx.beginPath();
      ctx.arc(0, 0, 26 + hash(i + 4) * 1.8, a0, a0 + 0.72);
      ctx.stroke();
    }
  }
  paintArmor(ctx, p, reduced, alpha);
  ctx.globalAlpha = alpha;
}

function plate(ctx, ax, ay, bx, by, cx0, cy, dx, dy) {
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.quadraticCurveTo((ax + bx) * 0.5, ay - 1.4, bx, by);
  ctx.lineTo(cx0, cy);
  ctx.quadraticCurveTo((cx0 + dx) * 0.5, cy + 1.2, dx, dy);
  ctx.closePath();
  ctx.fillStyle = "#8d4a32";
  ctx.fill();
  ctx.lineWidth = 3.4;
  ctx.strokeStyle = PAPER;
  ctx.stroke();
  ctx.lineWidth = 1.7;
  ctx.strokeStyle = INK;
  ctx.stroke();
}

function paintArmor(ctx, p, reduced, alpha) {
  const plates = p.armorTier | 0;
  if (!plates) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  plate(ctx, -12, -7.6, 12, -8.2, 13, 7.4, -11, 8.2);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-4, -2.2);
  ctx.lineTo(4, -2.6);
  ctx.moveTo(-3, 2.2);
  ctx.lineTo(3.5, 1.8);
  ctx.stroke();
  if (plates > 1) plate(ctx, -18, 5.2, 5, 4.4, 6, 19.2, -17, 20);
  if (plates > 2) {
    plate(ctx, -18, -5.2, 5, -4.4, 6, -19.2, -17, -20);
    ctx.fillStyle = PAPER;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.15;
    for (let i = 0; i < 6; i++) {
      const x = -7 + i * 3.1;
      ctx.beginPath();
      ctx.arc(x, 0.2, 1.35, 0, TAU);
      ctx.fill();
      ctx.stroke();
    }
  }
  if (p.scuff > 0) {
    const spin = reduced ? 0.6 : (0.35 - p.scuff) * 8;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    for (let i = 0; i < 6; i++) {
      const a = spin + i * 1.05;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 6, Math.sin(a) * 4.5);
      ctx.lineTo(Math.cos(a) * (15 + (plates > 2 ? 4 : 0)), Math.sin(a) * (11 + (plates > 2 ? 3 : 0)));
      ctx.stroke();
    }
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-3, -1);
    ctx.lineTo(6, 3.5);
    ctx.moveTo(0, -3.5);
    ctx.lineTo(5, 1);
    ctx.stroke();
  }
  ctx.restore();
}

export function paintShield(ctx, x, y, seed) {
  traceLoop(ctx, x, y, 26, 25, 0, seed, 16, 1.6);
  ctx.stroke();
}

export function paintScrap(ctx, q, i) {
  const s = q.size;
  ctx.beginPath();
  ctx.moveTo(-s * (0.35 + hash(i * 3)), -s * 0.25);
  ctx.lineTo(s * (0.55 + hash(i + 1) * 0.4), -s * hash(i + 2) * 0.3);
  ctx.lineTo(s * (0.15 + hash(i + 4) * 0.3), s * (0.45 + hash(i + 5) * 0.35));
  ctx.lineTo(-s * 0.55, s * (0.2 + hash(i + 6) * 0.3));
  ctx.closePath();
  ctx.fill();
}

export function paintSplatter(ctx, x, y, r, seed) {
  traceLoop(ctx, x, y, r, r * (0.86 + hash(seed) * 0.2), hash(seed + 1) * 2, seed, 12, r * 0.18);
  ctx.stroke();
}

export function paintReticle(ctx, x, y) {
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x + 5, y + 0.5);
  ctx.lineTo(x + 13, y - 0.8);
  ctx.moveTo(x - 5, y - 0.4);
  ctx.lineTo(x - 12, y + 0.7);
  ctx.moveTo(x + 0.6, y + 5);
  ctx.lineTo(x - 0.4, y + 13);
  ctx.moveTo(x - 0.5, y - 5);
  ctx.lineTo(x + 0.8, y - 12);
  ctx.stroke();
}

export function pathDisc(ctx, x, y, r, seed) {
  traceLoop(ctx, x, y, r, r * 0.97, 0, seed, 18, Math.max(1.5, r * 0.04));
}
