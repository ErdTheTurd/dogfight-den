/**
 * Hand-inked drawing. Outlines are seeded per object so they stay still,
 * but the pen does not hit the same point twice. No per-frame allocations.
 */

import { ARENA_R, CRATE_COLOR, WARN_R } from "./content.js";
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

const STAIN_N = 8;
const STAINS = new Float32Array(STAIN_N * 5);
const TUFT_N = 22;
const TUFTS = new Float32Array(TUFT_N * 3);
const SCRIBBLE_N = 4;
const SCRIBBLE_PTS = 7;
const SCRIBBLES = new Float32Array(SCRIBBLE_N * SCRIBBLE_PTS * 2);

function fillSeed(start) {
  let s = start | 0;
  return function rnd() {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

{
  const rnd = fillSeed(19);
  for (let i = 0; i < STAIN_N; i++) {
    const a = rnd() * TAU;
    const r = rnd() * (ARENA_R - 120);
    STAINS[i * 5] = Math.cos(a) * r;
    STAINS[i * 5 + 1] = Math.sin(a) * r;
    STAINS[i * 5 + 2] = 70 + rnd() * 180;
    STAINS[i * 5 + 3] = 40 + rnd() * 110;
    STAINS[i * 5 + 4] = rnd() * Math.PI;
  }
  for (let i = 0; i < TUFT_N; i++) {
    const a = rnd() * TAU;
    const r = 60 + rnd() * (ARENA_R - 140);
    TUFTS[i * 3] = Math.cos(a) * r;
    TUFTS[i * 3 + 1] = Math.sin(a) * r;
    TUFTS[i * 3 + 2] = rnd() * TAU;
  }
  for (let s = 0; s < SCRIBBLE_N; s++) {
    let x = (rnd() - 0.5) * ARENA_R * 1.4;
    let y = (rnd() - 0.5) * ARENA_R * 1.4;
    const dir = rnd() * TAU;
    for (let p = 0; p < SCRIBBLE_PTS; p++) {
      SCRIBBLES[(s * SCRIBBLE_PTS + p) * 2] = x;
      SCRIBBLES[(s * SCRIBBLE_PTS + p) * 2 + 1] = y;
      x += Math.cos(dir + (rnd() - 0.5) * 1.2) * (80 + rnd() * 140);
      y += Math.sin(dir + (rnd() - 0.5) * 1.2) * (80 + rnd() * 140);
    }
  }
}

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

export function paintField(ctx, paper, camX, camY, halfW, halfH, edge) {
  traceLoop(ctx, 0, 0, ARENA_R, ARENA_R, 0, 3, 56, 12);
  ctx.fillStyle = FIELD;
  ctx.fill();

  ctx.save();
  traceLoop(ctx, 0, 0, ARENA_R - 2, ARENA_R - 2, 0, 3, 56, 12);
  ctx.clip();

  for (let i = 0; i < STAIN_N; i++) {
    const x = STAINS[i * 5];
    const y = STAINS[i * 5 + 1];
    traceLoop(ctx, x, y, STAINS[i * 5 + 2], STAINS[i * 5 + 3], STAINS[i * 5 + 4], 30 + i * 9, 16, 14);
    ctx.fillStyle = i % 2 === 0 ? FIELD_DARK : FIELD_LIGHT;
    ctx.fill();
  }

  if (paper) {
    const tile = 256;
    const left = camX - halfW;
    const top = camY - halfH;
    const x0 = Math.floor(left / tile) * tile;
    const y0 = Math.floor(top / tile) * tile;
    const right = camX + halfW;
    const bot = camY + halfH;
    ctx.save();
    ctx.globalAlpha = 0.5;
    for (let x = x0; x < right; x += tile) {
      for (let y = y0; y < bot; y += tile) ctx.drawImage(paper, x, y);
    }
    ctx.restore();
  }

  ctx.strokeStyle = "rgba(42,33,24,0.24)";
  ctx.lineWidth = 1.7;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (let s = 0; s < SCRIBBLE_N; s++) {
    ctx.beginPath();
    for (let p = 0; p < SCRIBBLE_PTS; p++) {
      const o = (s * SCRIBBLE_PTS + p) * 2;
      if (p === 0) ctx.moveTo(SCRIBBLES[o], SCRIBBLES[o + 1]);
      else ctx.lineTo(SCRIBBLES[o], SCRIBBLES[o + 1]);
    }
    ctx.stroke();
  }

  traceLoop(ctx, 0, 0, 720, 700, 0.2, 15, 40, 10);
  ctx.strokeStyle = "rgba(42,33,24,0.12)";
  ctx.lineWidth = 1.4;
  ctx.setLineDash([10, 14, 4, 16]);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.strokeStyle = "rgba(74,58,36,0.55)";
  ctx.lineWidth = 1.55;
  for (let i = 0; i < TUFT_N; i++) {
    const x = TUFTS[i * 3];
    const y = TUFTS[i * 3 + 1];
    const rot = TUFTS[i * 3 + 2];
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.beginPath();
    ctx.moveTo(0, 3);
    ctx.quadraticCurveTo(-2, -5, -1.2, -11);
    ctx.moveTo(0, 3);
    ctx.quadraticCurveTo(1.5, -7, 4, -10);
    ctx.moveTo(1, 2);
    ctx.quadraticCurveTo(3, -3, 2, -8);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  ctx.beginPath();
  ctx.arc(0, 0, ARENA_R - 2, 0, TAU);
  ctx.arc(0, 0, WARN_R + 6, 0, TAU, true);
  ctx.fillStyle = edge > 0.05 ? "rgba(122,52,28,0.34)" : "rgba(122,52,28,0.18)";
  ctx.fill("evenodd");

  ctx.lineCap = "round";
  ctx.strokeStyle = edge > 0.2 ? "rgba(122,52,28,0.9)" : "rgba(122,52,28,0.55)";
  ctx.lineWidth = 1.7;
  for (let i = 0; i < 42; i++) {
    if (hash(i * 9) < 0.16) continue;
    const a = (i / 42) * TAU + (hash(i + 2) - 0.5) * 0.09;
    const inner = WARN_R + 8 + hash(i + 5) * 18;
    const outer = ARENA_R - 8 - hash(i + 8) * 14;
    const c = Math.cos(a);
    const s = Math.sin(a);
    ctx.beginPath();
    ctx.moveTo(c * inner, s * inner);
    ctx.lineTo(c * outer + (hash(i + 1) - 0.5) * 10, s * outer + (hash(i + 4) - 0.5) * 10);
    ctx.stroke();
  }

  traceLoop(ctx, 0, 0, WARN_R, WARN_R, 0, 8, 48, 8);
  ctx.strokeStyle = "#7a341c";
  ctx.lineWidth = edge > 0.05 ? 3.4 : 2.4;
  ctx.stroke();

  traceLoop(ctx, 0, 0, ARENA_R, ARENA_R, 0, 4, 56, 11);
  ctx.strokeStyle = "#3a2a22";
  ctx.lineWidth = 8;
  ctx.stroke();
  traceLoop(ctx, 0, 0, ARENA_R + 3, ARENA_R - 2, 0.01, 6, 48, 9);
  ctx.strokeStyle = "rgba(42,33,24,0.35)";
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.fillStyle = "rgba(42,33,24,0.62)";
  ctx.font = "700 17px Kalam, cursive";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const labels = ["N", "E", "S", "W"];
  for (let i = 0; i < 4; i++) {
    const a = -Math.PI / 2 + i * (Math.PI / 2);
    ctx.save();
    ctx.translate(Math.cos(a) * (WARN_R - 34), Math.sin(a) * (WARN_R - 34));
    ctx.rotate((hash(i + 12) - 0.5) * 0.18);
    ctx.fillText(labels[i], 0, 0);
    ctx.restore();
  }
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
    const spin = reduced ? 0.6 : (0.42 - p.scuff) * 7;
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
