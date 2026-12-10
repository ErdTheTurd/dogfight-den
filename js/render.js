/**
 * Draws a GameSim. Does not mutate gameplay state.
 * Particles live here; they are presentation, not authority.
 */

import { CHUNK, CRATE_COLOR, GROUND_PARALLAX, PLANE_HP, RADAR_R, TRAIL } from "./content.js";
import {
  INK,
  PAPER,
  makePaperTile,
  paintCloud,
  paintCrate,
  paintGround,
  paintInkPlane,
  paintMine,
  paintReticle,
  paintScrap,
  paintShield,
  paintSplatter,
  pathDisc,
  sectorName,
} from "./ink.js";
import { lerp, lerpAng, TAU } from "./math.js";
import { EV_BOOM, EV_HIT, EV_KILL, EV_MISSILE, EV_PICKUP, EV_POP } from "./sim.js";

const PARTS = 380;

const PLUS = [];
for (let s = 0; s <= 8; s++) PLUS.push("+" + (100 + 25 * s));

function makePart() {
  return {
    on: false,
    x: 0, y: 0, vx: 0, vy: 0,
    life: 0, max: 1, size: 2, rot: 0, vr: 0,
    kind: 0, color: INK,
  };
}

export class Renderer {
  constructor(canvas, sim) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d", { alpha: false });
    this.sim = sim;
    this.w = 1;
    this.h = 1;
    this.dpr = 1;
    this.zoom = 1;
    this.camX = 0;
    this.camY = 0;
    // The sim's floating origin as this view last saw it.
    this.chunkX = sim.chunkX;
    this.chunkY = sim.chunkY;
    this.gx = 0;
    this.gy = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.burnZoom = 0;
    this.lastSeq = 0;
    this.pCursor = 0;
    this.parts = new Array(PARTS);
    for (let i = 0; i < PARTS; i++) this.parts[i] = makePart();
    this.order = new Array(sim.planes.length);
    this.offI = [0, 0, 0, 0];
    this.offD = [0, 0, 0, 0];
    this.paper = makePaperTile();
    this.showReticle = false;
    this.curls = Object.create(null);
    this.retX = 0;
    this.retY = 0;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    this.reduced = mq.matches;
    mq.addEventListener("change", () => {
      this.reduced = mq.matches;
    });
    this.resize();
  }

  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = this.canvas.clientWidth | 0;
    const h = this.canvas.clientHeight | 0;
    if (w < 1 || h < 1) return;
    this.w = w;
    this.h = h;
    this.dpr = dpr;
    const pw = Math.round(w * dpr);
    const ph = Math.round(h * dpr);
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
    }
    // Shorter side shows about 1200 world units.
    const span = 1200;
    let zoom = Math.min(w, h) / span;
    if (zoom < 0.3) zoom = 0.3;
    if (zoom > 1.05) zoom = 1.05;
    this.zoom = zoom;
    // Burn pulls the view out by 4%, so spawns clear that too.
    this.sim.viewHW = (w / zoom) * 0.52;
    this.sim.viewHH = (h / zoom) * 0.52;
  }

  /** Follow the sim when it shifts its origin, so the camera and particles do not jump. */
  syncOrigin() {
    const sim = this.sim;
    if (sim.chunkX === this.chunkX && sim.chunkY === this.chunkY) return;
    const dx = (sim.chunkX - this.chunkX) * CHUNK;
    const dy = (sim.chunkY - this.chunkY) * CHUNK;
    this.chunkX = sim.chunkX;
    this.chunkY = sim.chunkY;
    this.camX -= dx;
    this.camY -= dy;
    const ps = this.parts;
    for (let i = 0; i < ps.length; i++) {
      ps[i].x -= dx;
      ps[i].y -= dy;
    }
    for (const id in this.curls) {
      const bag = this.curls[id];
      for (let k = 0; k < bag.lx.length; k++) {
        bag.lx[k] -= dx;
        bag.ly[k] -= dy;
      }
      for (let k = 0; k < bag.rx.length; k++) {
        bag.rx[k] -= dx;
        bag.ry[k] -= dy;
      }
    }
  }

  acquire() {
    const ps = this.parts;
    const n = ps.length;
    let i = this.pCursor;
    for (let k = 0; k < n; k++) {
      if (!ps[i].on) {
        this.pCursor = (i + 1) % n;
        ps[i].on = true;
        return ps[i];
      }
      i++;
      if (i === n) i = 0;
    }
    return null;
  }

  addShake(amount) {
    if (this.reduced || amount <= 0) return;
    this.shakeX += (Math.random() - 0.5) * 18 * amount;
    this.shakeY += (Math.random() - 0.5) * 14 * amount;
  }

  drain() {
    this.syncOrigin();
    const ev = this.sim.ev;
    const seq = this.sim.seq;
    const last = this.lastSeq;
    if (seq === last) return;
    for (let i = 0; i < ev.length; i++) {
      const e = ev[i];
      if (e.seq > last && e.seq <= seq) this.onEvent(e);
    }
    this.lastSeq = seq;
  }

  onEvent(e) {
    const player = this.sim.player;
    if (e.type === EV_HIT) {
      this.sparks(e.x, e.y, e.c > 4 ? 5 : 2);
      if (player && e.b === player.id) this.marker(e.x, e.y);
      if (player && e.a === player.id && e.c > 4) this.addShake(0.16);
    } else if (e.type === EV_KILL) {
      const plane = this.sim.planeById(e.a);
      this.boom(e.x, e.y, plane ? plane.color : INK, true);
      if (e.c > 0 && player && e.b === player.id) {
        this.floater(e.x, e.y - 16, e.c);
        this.coins(e.x, e.y);
        this.addShake(0.28);
      }
      if (player && e.a === player.id) this.addShake(0.7);
    } else if (e.type === EV_BOOM) {
      const col = e.c === 2 ? "#6b4428" : "#9d2f2f";
      this.boom(e.x, e.y, col, e.a > 40);
      if (player && player.alive) {
        const dx = player.x - e.x;
        const dy = player.y - e.y;
        if (dx * dx + dy * dy < 220 * 220) this.addShake(0.22);
      }
    } else if (e.type === EV_POP) {
      this.sparks(e.x, e.y, 4);
    } else if (e.type === EV_PICKUP) {
      this.burst(e.x, e.y, CRATE_COLOR[e.b] || INK);
    } else if (e.type === EV_MISSILE) {
      this.sparks(e.x, e.y, 2);
    }
  }

  sparks(x, y, n) {
    if (this.reduced) n = n > 2 ? 2 : n;
    for (let i = 0; i < n; i++) {
      const q = this.acquire();
      if (!q) return;
      const a = Math.random() * TAU;
      const sp = 70 + Math.random() * 170;
      q.kind = 1;
      q.x = x;
      q.y = y;
      q.vx = Math.cos(a) * sp;
      q.vy = Math.sin(a) * sp;
      q.life = q.max = 0.1 + Math.random() * 0.14;
      q.size = 5 + Math.random() * 7;
      q.color = i % 2 ? PAPER : INK;
    }
  }

  boom(x, y, color, big) {
    const n = this.reduced ? (big ? 6 : 3) : big ? 18 : 8;
    for (let i = 0; i < n; i++) {
      const q = this.acquire();
      if (!q) return;
      const a = (i / n) * TAU + Math.random() * 0.4;
      const sp = 50 + Math.random() * (big ? 240 : 110);
      q.kind = 0;
      q.x = x;
      q.y = y;
      q.vx = Math.cos(a) * sp;
      q.vy = Math.sin(a) * sp;
      q.life = q.max = 0.32 + Math.random() * 0.38;
      q.size = 3 + Math.random() * (big ? 6 : 3.5);
      q.rot = Math.random() * TAU;
      q.vr = (Math.random() - 0.5) * 9;
      q.color = i % 3 === 0 ? PAPER : color;
    }
    if (!this.reduced && big) {
      for (let i = 0; i < 3; i++) {
        const q = this.acquire();
        if (!q) break;
        const a = Math.random() * TAU;
        q.kind = 3;
        q.x = x;
        q.y = y;
        q.vx = Math.cos(a) * 20;
        q.vy = Math.sin(a) * 20;
        q.life = q.max = 0.45;
        q.size = 8 + Math.random() * 6;
        q.color = PAPER;
      }
    }
    const ring = this.acquire();
    if (ring) {
      ring.kind = 2;
      ring.x = x;
      ring.y = y;
      ring.vx = 0;
      ring.vy = 0;
      ring.life = ring.max = big ? 0.38 : 0.24;
      ring.size = big ? 14 : 6;
      ring.color = INK;
    }
  }

  burst(x, y, color) {
    const n = this.reduced ? 4 : 8;
    for (let i = 0; i < n; i++) {
      const q = this.acquire();
      if (!q) return;
      const a = (i / n) * TAU;
      q.kind = 0;
      q.x = x;
      q.y = y;
      q.vx = Math.cos(a) * 90;
      q.vy = Math.sin(a) * 90;
      q.life = q.max = 0.28;
      q.size = 3;
      q.rot = a;
      q.vr = 0;
      q.color = color;
    }
  }

  marker(x, y) {
    const q = this.acquire();
    if (!q) return;
    q.kind = 6;
    q.x = x;
    q.y = y;
    q.vx = 0;
    q.vy = 0;
    q.life = q.max = 0.28;
    q.size = 11;
    q.rot = 0.4;
    q.color = INK;
  }

  coins(x, y) {
    const n = this.reduced ? 3 : 7;
    for (let i = 0; i < n; i++) {
      const q = this.acquire();
      if (!q) return;
      const a = (i / n) * TAU;
      const sp = 50 + (i % 3) * 28;
      q.kind = 7;
      q.x = x;
      q.y = y;
      q.vx = Math.cos(a) * sp;
      q.vy = Math.sin(a) * sp - 20;
      q.life = q.max = 0.45;
      q.size = 4.5;
      q.color = "#e4c37a";
    }
  }

  floater(x, y, pts) {
    const q = this.acquire();
    if (!q) return;
    const idx = Math.round((pts - 100) / 25);
    q.kind = 5;
    q.size = idx < 0 ? 0 : idx > 8 ? 8 : idx;
    q.x = x;
    q.y = y;
    q.vx = 0;
    q.vy = -32;
    q.life = q.max = 0.75;
    q.color = INK;
  }

  draw(alpha, dt) {
    const ctx = this.ctx;
    const sim = this.sim;
    const player = sim.player;
    this.syncOrigin();
    this.follow(player, alpha, dt);
    this.shakeX += (0 - this.shakeX) * Math.min(1, dt * 16);
    this.shakeY += (0 - this.shakeY) * Math.min(1, dt * 16);
    this.stepParts(dt);

    const dpr = this.dpr;
    const z = this.viewZoom();
    // Ground first, on its own slower layer, centred on the screen.
    ctx.setTransform(dpr * z, 0, 0, dpr * z, dpr * (this.w * 0.5 + this.shakeX), dpr * (this.h * 0.5 + this.shakeY));
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    this.drawField(ctx, sim, z);

    const ox = this.w * 0.5 - this.camX * z + this.shakeX;
    const oy = this.h * 0.5 - this.camY * z + this.shakeY;
    ctx.setTransform(dpr * z, 0, 0, dpr * z, dpr * ox, dpr * oy);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";

    this.drawClouds(ctx, sim, true);
    this.drawMines(ctx, sim);
    this.drawCrates(ctx, sim);
    this.drawBullets(ctx, sim, alpha);
    this.drawMissiles(ctx, sim, alpha);
    this.drawPlanes(ctx, sim, alpha);
    this.drawMagnet(ctx, sim);
    this.drawClouds(ctx, sim, false);
    this.drawLasers(ctx, sim, alpha);
    this.drawParts(ctx);
    this.drawNames(ctx, sim, alpha);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const pads = document.body.classList.contains("pads");
    if (this.placeMap(pads)) this.drawMap(ctx, sim);
    if (sim.started && player && player.alive) this.drawOffscreen(ctx, sim, alpha);
    if (this.showReticle) paintReticle(ctx, this.retX, this.retY);
  }

  follow(player, alpha, dt) {
    let tx = Math.cos(this.sim.time * 0.045) * 260;
    let ty = Math.sin(this.sim.time * 0.037) * 190;
    if (player && player.joined) {
      const h = lerpAng(player.pHeading, player.heading, alpha);
      const x = lerp(player.px, player.x, alpha);
      const y = lerp(player.py, player.y, alpha);
      const look = player.alive ? 78 : 0;
      tx = x + Math.cos(h) * look;
      ty = y + Math.sin(h) * look;
    }
    const k = 1 - Math.exp(-dt * 5.2);
    this.camX += (tx - this.camX) * k;
    this.camY += (ty - this.camY) * k;
  }

  drawField(ctx, sim, z) {
    // Absolute ground position in doubles; paintGround only draws offsets from it.
    this.gx = (this.camX + sim.chunkX * CHUNK) * GROUND_PARALLAX;
    this.gy = (this.camY + sim.chunkY * CHUNK) * GROUND_PARALLAX;
    paintGround(ctx, this.paper, this.gx, this.gy, (this.w / z) * 0.5 + 40, (this.h / z) * 0.5 + 40);
  }

  drawClouds(ctx, sim, shadow) {
    const cs = sim.clouds;
    const z = this.viewZoom();
    for (let i = 0; i < cs.length; i++) {
      const c = cs[i];
      if (!this.near(c.x, c.y, (c.rx * 1.3 + 24) * z)) continue;
      paintCloud(ctx, c, i, shadow);
    }
  }

  drawMines(ctx, sim) {
    const bag = sim.mines;
    for (let i = 0; i < bag.n; i++) {
      const m = bag.arr[i];
      if (!this.near(m.x, m.y, 40)) continue;
      const armed = m.arm <= 0;
      const blink = this.reduced || ((sim.time * 6) | 0) % 2 === 0;
      paintMine(ctx, m, armed, armed && blink);
    }
  }

  drawCrates(ctx, sim) {
    for (let i = 0; i < sim.crates.length; i++) {
      const c = sim.crates[i];
      if (!c.active || !this.near(c.x, c.y, 30)) continue;
      const bob = this.reduced ? 0 : Math.sin(sim.time * 2.2 + i) * 3.5;
      paintCrate(ctx, c, c.y + bob);
    }
  }

  drawMagnet(ctx, sim) {
    const p = sim.player;
    if (!p || !p.alive) return;
    const z = this.viewZoom() || 1;
    const px = (n) => n / z;
    let any = false;
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (let i = 0; i < sim.crates.length; i++) {
      const c = sim.crates[i];
      if (!c.active || !c.tug) continue;
      if (!this.near(c.x, c.y, 160) && !this.near(p.x, p.y, 80)) continue;
      any = true;
      const ang = Math.atan2(c.y - p.y, c.x - p.x);
      const sx = p.x + Math.cos(ang) * 24;
      const sy = p.y + Math.sin(ang) * 24;
      const mx = (sx + c.x) * 0.5 + Math.sin(ang) * 28;
      const my = (sy + c.y) * 0.5 - Math.cos(ang) * 28;
      ctx.strokeStyle = "#7a341c";
      ctx.lineWidth = px(3.1);
      ctx.setLineDash([px(16), px(9)]);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(mx, my, c.x, c.y);
      ctx.stroke();
      ctx.setLineDash([]);
      const hook = px(14);
      ctx.lineWidth = px(3.4);
      ctx.beginPath();
      ctx.moveTo(c.x, c.y);
      ctx.lineTo(c.x - Math.cos(ang - 0.65) * hook, c.y - Math.sin(ang - 0.65) * hook);
      ctx.moveTo(c.x, c.y);
      ctx.lineTo(c.x - Math.cos(ang + 0.65) * hook, c.y - Math.sin(ang + 0.65) * hook);
      ctx.stroke();
    }
    if (any) {
      const r = sim.magnetR || 90;
      ctx.strokeStyle = "#6b4428";
      ctx.lineWidth = px(2.4);
      const steps = 7;
      for (let i = 0; i < steps; i++) {
        const a0 = (i / steps) * TAU + 0.08;
        const a1 = a0 + (TAU / steps) * 0.55;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, a0, a1);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  drawBullets(ctx, sim, alpha) {
    const bag = sim.bullets;
    for (let i = 0; i < bag.n; i++) {
      const b = bag.arr[i];
      const x = lerp(b.px, b.x, alpha);
      const y = lerp(b.py, b.y, alpha);
      if (!this.near(x, y, 16)) continue;
      const ang = Math.atan2(b.vy, b.vx);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      const guns = b.owner === sim.player.id ? (sim.gunsTier || 0) : 0;
      const len = (b.kind === 4 ? 6 : 8) + guns * 2.4;
      ctx.lineCap = "round";
      if (b.kind === 1) ctx.strokeStyle = "#b36a12";
      else if (b.kind === 4) ctx.strokeStyle = "#4f5d28";
      else if (b.owner === sim.player.id) ctx.strokeStyle = PAPER;
      else ctx.strokeStyle = INK;
      ctx.lineWidth = (b.kind === 4 ? 3.4 : 2.4) + guns * 0.85;
      ctx.beginPath();
      ctx.moveTo(-len * 0.5, 0);
      ctx.lineTo(len * 0.5, b.kind === 4 ? 0.6 : 0);
      ctx.stroke();
      if (b.kind !== 1 && b.kind !== 4 && b.owner === sim.player.id) {
        ctx.strokeStyle = INK;
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  drawMissiles(ctx, sim, alpha) {
    const bag = sim.missiles;
    for (let i = 0; i < bag.n; i++) {
      const m = bag.arr[i];
      const x = lerp(m.px, m.x, alpha);
      const y = lerp(m.py, m.y, alpha);
      if (!this.near(x, y, 20)) continue;
      const h = lerpAng(m.pHeading, m.heading, alpha);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(h);
      const j = ((m.owner * 17) % 5) * 0.25;
      ctx.fillStyle = "#9d2f2f";
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.25;
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(11, j * 0.2);
      ctx.quadraticCurveTo(4, 3.4, -7, 2.2);
      ctx.lineTo(-8, -1.6);
      ctx.quadraticCurveTo(3, -3.2, 11, -0.4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = PAPER;
      ctx.beginPath();
      ctx.arc(4, 0, 1.3, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  }

  drawPlanes(ctx, sim, alpha) {
    const ps = sim.planes;
    const order = this.order;
    let n = 0;
    for (let i = 0; i < ps.length; i++) {
      if (ps[i].joined && ps[i].alive) order[n++] = i;
    }
    for (let i = 1; i < n; i++) {
      const v = order[i];
      const y = ps[v].y;
      let j = i - 1;
      while (j >= 0 && ps[order[j]].y > y) {
        order[j + 1] = order[j];
        j--;
      }
      order[j + 1] = v;
    }
    for (let i = 0; i < n; i++) {
      const p = ps[order[i]];
      const x = lerp(p.px, p.x, alpha);
      const y = lerp(p.py, p.y, alpha);
      const h = lerpAng(p.pHeading, p.heading, alpha);
      if (!this.near(x, y, 50)) continue;
      this.drawTrail(ctx, p, x, y, h);
      this.drawCurls(ctx, p, x, y, h, sim.time);
      let fade = 1;
      if (p.hidden) fade = p.isPlayer ? 0.8 : 0.36;
      if (p.invuln > 0) {
        if (this.reduced) fade *= 0.7;
        else fade *= Math.sin(sim.time * 26) > 0 ? 1 : 0.38;
      }
      this.paintPlane(ctx, p, x, y, h, fade, sim.time);
    }
  }

  drawTrail(ctx, p, x, y, h) {
    const count = p.trailN;
    if (count < 2) return;
    const limit = this.reduced ? 7 : count;
    const n = count < limit ? count : limit;
    const start = (p.trailI - n + TRAIL) % TRAIL;
    ctx.beginPath();
    for (let k = 0; k < n; k++) {
      const i = (start + k) % TRAIL;
      const tx = p.trail[i * 2];
      const ty = p.trail[i * 2 + 1];
      if (k === 0) {
        if (p.engineTier > 0 && n >= 2) {
          const j = (start + 1) % TRAIL;
          const nx = p.trail[j * 2];
          const ny = p.trail[j * 2 + 1];
          const dx = tx - nx;
          const dy = ty - ny;
          const len = Math.hypot(dx, dy) || 1;
          const extra = 56 * p.engineTier;
          ctx.moveTo(tx + (dx / len) * extra, ty + (dy / len) * extra);
          ctx.lineTo(tx, ty);
        } else ctx.moveTo(tx, ty);
      } else ctx.lineTo(tx, ty);
    }
    ctx.lineTo(x - Math.cos(h) * 16, y - Math.sin(h) * 16);
    ctx.lineCap = "round";
    if (p.burning && !this.reduced) {
      ctx.strokeStyle = "rgba(194,69,45,0.28)";
      ctx.lineWidth = 9;
      ctx.stroke();
    }
    if (p.burning) ctx.strokeStyle = this.reduced ? "rgba(194,69,45,0.45)" : "rgba(194,69,45,0.72)";
    else if (p.overT > 0) ctx.strokeStyle = "rgba(179,106,18,0.55)";
    else if (p.trailStyle === "chalk") ctx.strokeStyle = "rgba(246,239,226,0.9)";
    else if (p.trailStyle === "rust") ctx.strokeStyle = "rgba(122,52,28,0.8)";
    else if (p.trailInk) ctx.strokeStyle = p.trailInk;
    else ctx.strokeStyle = "rgba(42,33,24,0.28)";
    const ramp = p.burnRamp > 0 ? p.burnRamp : p.burning ? 1 : 0;
    ctx.lineWidth = 1.7 + (this.reduced ? 0.8 : 2.2) * ramp + (p.engineTier || 0) * 1.35;
    if (!p.burning && p.trailStyle === "chalk") ctx.lineWidth += 2.4;
    if (!p.burning && p.trailStyle === "rust") ctx.setLineDash([8, 6]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  drawCurls(ctx, p, x, y, h, time) {
    if (!p.agilityTier) return;
    const z = this.viewZoom() || 1;
    let bag = this.curls[p.id];
    if (!bag) {
      bag = { lx: [], ly: [], lt: [], rx: [], ry: [], rt: [] };
      this.curls[p.id] = bag;
    }
    const life = 0.6;
    const prune = (xs, ys, ts) => {
      let cut = 0;
      while (cut < ts.length && time - ts[cut] > life) cut++;
      if (cut) {
        xs.splice(0, cut);
        ys.splice(0, cut);
        ts.splice(0, cut);
      }
    };
    prune(bag.lx, bag.ly, bag.lt);
    prune(bag.rx, bag.ry, bag.rt);
    const turning = p.angVel > 0.4 || p.angVel < -0.4 || p.bank > 0.22 || p.bank < -0.22;
    const last = bag.lt.length ? bag.lt[bag.lt.length - 1] : 0;
    if (turning && time - last > 0.07) {
      const px = -Math.sin(h);
      const py = Math.cos(h);
      const span = 20;
      bag.lx.push(x + px * span);
      bag.ly.push(y + py * span);
      bag.lt.push(time);
      bag.rx.push(x - px * span);
      bag.ry.push(y - py * span);
      bag.rt.push(time);
      if (bag.lt.length > 16) {
        bag.lx.shift();
        bag.ly.shift();
        bag.lt.shift();
        bag.rx.shift();
        bag.ry.shift();
        bag.rt.shift();
      }
    }
    const side = p.bank >= 0 ? 1 : -1;
    this.strokeCurl(ctx, bag.lx, bag.ly, p.agilityTier, z, side);
    this.strokeCurl(ctx, bag.rx, bag.ry, p.agilityTier, z, -side);
  }

  strokeCurl(ctx, xs, ys, tier, z, hook) {
    if (xs.length < 2) return;
    ctx.save();
    ctx.strokeStyle = "#8d4a32";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const base = (1.55 + tier * 0.28) / z;
    const n = xs.length;
    for (let i = n - 1; i > 0; i--) {
      const u = (n - 1 - i) / (n - 1);
      ctx.globalAlpha = 0.9 * (1 - u * 0.82);
      ctx.lineWidth = base * (1 - u * 0.72);
      ctx.beginPath();
      ctx.moveTo(xs[i], ys[i]);
      ctx.lineTo(xs[i - 1], ys[i - 1]);
      ctx.stroke();
    }
    const x0 = xs[0];
    const y0 = ys[0];
    const x1 = xs[1];
    const y1 = ys[1];
    const dx = x0 - x1;
    const dy = y0 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const curl = (7 + tier * 2.5) * hook;
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = base * 0.35;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(x0 + (-dy / len) * curl, y0 + (dx / len) * curl, x0 + (dx / len) * (6 + tier * 2), y0 + (dy / len) * (6 + tier * 2));
    ctx.stroke();
    ctx.restore();
  }

  paintPlane(ctx, p, x, y, h, alpha, time) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(h);
    const z = this.viewZoom() || 1;
    const natural = 52 * z;
    const boost = Math.min(1.8, Math.max(1, 40 / natural));
    ctx.scale(1.16 * boost, 1.16 * boost);
    ctx.globalAlpha = alpha;
    if (p.engineTier > 0) {
      const lines = 2 + p.engineTier * 2;
      ctx.save();
      ctx.strokeStyle = INK;
      ctx.globalAlpha = alpha * (0.45 + p.engineTier * 0.12);
      ctx.lineWidth = 1.7;
      ctx.lineCap = "round";
      for (let i = 0; i < lines; i++) {
        const yy = (i - (lines - 1) / 2) * 4.2;
        const wobble = this.reduced ? 0 : Math.sin(time * 8 + i * 1.7) * 1.4;
        const len = 14 + p.engineTier * 12;
        const back = 34 + p.engineTier * 8;
        ctx.beginPath();
        ctx.moveTo(-back - wobble, yy);
        ctx.lineTo(-back - len, yy + wobble * 0.35);
        ctx.stroke();
      }
      ctx.restore();
      ctx.globalAlpha = alpha;
    }
    paintInkPlane(ctx, p, time, this.reduced);
    ctx.restore();

    if (p.shieldT > 0 && p.shieldHp > 0) {
      ctx.save();
      ctx.globalAlpha = alpha * 0.95;
      ctx.strokeStyle = "#2c5878";
      ctx.lineWidth = 2;
      paintShield(ctx, x, y, p.id * 3);
      ctx.restore();
    }
  }

  drawLasers(ctx, sim, alpha) {
    const ps = sim.planes;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      if (!p.alive || !p.laserOn) continue;
      const x = lerp(p.px, p.x, alpha);
      const y = lerp(p.py, p.y, alpha);
      const h = lerpAng(p.pHeading, p.heading, alpha);
      const len = p.laserLen > 0 ? p.laserLen : 540;
      const x0 = x + Math.cos(h) * 18;
      const y0 = y + Math.sin(h) * 18;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x0 + Math.cos(h) * len, y0 + Math.sin(h) * len);
      ctx.strokeStyle = "#1f6f78";
      ctx.lineWidth = 3.4;
      ctx.stroke();
      ctx.strokeStyle = PAPER;
      ctx.lineWidth = 1.15;
      ctx.stroke();
    }
  }

  stepParts(dt) {
    const drag = this.reduced ? 1 : Math.exp(-dt * 1.4);
    const ps = this.parts;
    for (let i = 0; i < ps.length; i++) {
      const q = ps[i];
      if (!q.on) continue;
      q.life -= dt;
      if (q.life <= 0) {
        q.on = false;
        continue;
      }
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.vx *= drag;
      q.vy *= drag;
      q.rot += q.vr * dt;
    }
  }

  drawParts(ctx) {
    const ps = this.parts;
    for (let i = 0; i < ps.length; i++) {
      const q = ps[i];
      if (!q.on) continue;
      const u = q.life / q.max;
      if (q.kind === 0) {
        ctx.save();
        ctx.translate(q.x, q.y);
        ctx.rotate(q.rot);
        ctx.globalAlpha = u > 1 ? 1 : u;
        ctx.fillStyle = q.color;
        paintScrap(ctx, q, i + 3);
        ctx.restore();
      } else if (q.kind === 1) {
        const ang = Math.atan2(q.vy, q.vx);
        ctx.globalAlpha = u;
        ctx.strokeStyle = q.color;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(q.x, q.y);
        ctx.lineTo(q.x - Math.cos(ang) * q.size, q.y - Math.sin(ang) * q.size);
        ctx.stroke();
        ctx.globalAlpha = 1;
      } else if (q.kind === 2) {
        const grow = 1 - u;
        ctx.globalAlpha = u;
        ctx.strokeStyle = q.color;
        ctx.lineWidth = 1.8;
        paintSplatter(ctx, q.x, q.y, q.size + grow * 28, i + 11);
        ctx.globalAlpha = 1;
      } else if (q.kind === 3) {
        ctx.beginPath();
        ctx.arc(q.x, q.y, q.size * (1.1 + (1 - u)), 0, TAU);
        ctx.globalAlpha = u * 0.4;
        ctx.fillStyle = q.color;
        ctx.fill();
        ctx.globalAlpha = 1;
      } else if (q.kind === 6) {
        ctx.save();
        ctx.translate(q.x, q.y);
        ctx.rotate(q.rot);
        ctx.globalAlpha = u;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(-q.size, 0);
        ctx.lineTo(q.size, 0);
        ctx.moveTo(0, -q.size * 0.72);
        ctx.lineTo(0, q.size * 0.72);
        ctx.stroke();
        ctx.restore();
        ctx.globalAlpha = 1;
      } else if (q.kind === 7) {
        ctx.beginPath();
        ctx.arc(q.x, q.y, q.size * (0.7 + u * 0.5), 0, TAU);
        ctx.globalAlpha = u;
        ctx.fillStyle = q.color;
        ctx.fill();
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = INK;
        ctx.stroke();
        ctx.globalAlpha = 1;
      } else if (q.kind === 5) {
        ctx.globalAlpha = u;
        ctx.fillStyle = INK;
        const zf = this.viewZoom() || 1;
        ctx.font = "700 " + 16 / zf + "px Kalam, cursive";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(PLUS[q.size | 0], q.x, q.y);
        ctx.globalAlpha = 1;
      }
    }
  }

  drawNames(ctx, sim, alpha) {
    const z = this.viewZoom() || 1;
    ctx.font = "700 " + 15 / z + "px Kalam, cursive";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const ps = sim.planes;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      if (!p.joined || !p.alive) continue;
      if (p.hidden && !p.isPlayer) continue;
      const x = lerp(p.px, p.x, alpha);
      const y = lerp(p.py, p.y, alpha);
      if (!this.near(x, y, 30)) continue;
      const ny = y - 26 / z;
      ctx.fillStyle = INK;
      ctx.fillText(p.name, x, ny);
      if (p.id === sim.leaderId && sim.started) {
        this.drawCrown(ctx, x, ny - 15 / z, z);
        ctx.font = "700 " + 15 / z + "px Kalam, cursive";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
      }
      const hp = p.hp / (p.maxHp || PLANE_HP);
      const w = 30 / z;
      const bar = 3.2 / z;
      ctx.fillStyle = "rgba(36,28,22,0.18)";
      ctx.fillRect(x - w * 0.5, ny + 10 / z, w, bar);
      ctx.fillStyle = p.color;
      const fw = w * (hp < 0 ? 0 : hp > 1 ? 1 : hp);
      ctx.fillRect(x - w * 0.5, ny + 10 / z, fw, bar);
    }
  }

  /** Player-centred radar, north up. Off-range pilots sit on the rim as ticks. */
  drawMap(ctx, sim) {
    const r = this.mapR;
    const cx = this.mapX;
    const cy = this.mapY;
    const you = sim.player;
    const live = you && you.joined;
    const ox = live ? you.x : this.camX;
    const oy = live ? you.y : this.camY;
    const reach = r - 7;
    const s = reach / RADAR_R;
    pathDisc(ctx, cx, cy, r, 9);
    ctx.fillStyle = "#e7d7b4";
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r - 3, 0, TAU);
    ctx.clip();
    ctx.strokeStyle = "rgba(42,33,24,0.2)";
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.arc(cx, cy, reach * 0.5, 0, TAU);
    ctx.moveTo(cx - reach, cy);
    ctx.lineTo(cx + reach, cy);
    ctx.moveTo(cx, cy - reach);
    ctx.lineTo(cx, cy + reach);
    ctx.stroke();
    ctx.setLineDash([]);
    for (let i = 0; i < sim.crates.length; i++) {
      const c = sim.crates[i];
      if (!c.active) continue;
      const dx = (c.x - ox) * s;
      const dy = (c.y - oy) * s;
      if (dx * dx + dy * dy > reach * reach) continue;
      ctx.fillStyle = CRATE_COLOR[c.type] || INK;
      ctx.fillRect(cx + dx - 1.6, cy + dy - 1.6, 3.2, 3.2);
    }
    const ps = sim.planes;
    const u = Math.max(0.9, this.mapR / 58);
    let leadX = 0;
    let leadY = 0;
    let leadRim = false;
    let leadSeen = false;
    let leadColor = INK;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      if (!p.joined || !p.alive || p.isPlayer) continue;
      const dx = (p.x - ox) * s;
      const dy = (p.y - oy) * s;
      const d = Math.hypot(dx, dy);
      const a = Math.atan2(dy, dx);
      let mx = cx + dx;
      let my = cy + dy;
      if (d > reach) {
        mx = cx + Math.cos(a) * (reach + 1);
        my = cy + Math.sin(a) * (reach + 1);
      }
      if (p.id === sim.leaderId) {
        leadSeen = true;
        leadRim = d > reach;
        leadX = mx;
        leadY = my;
        leadColor = p.color;
        continue;
      }
      ctx.fillStyle = p.color;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.1;
      if (d > reach) {
        // Off-radar pilot: a clear inked tick on the rim, pointing out.
        ctx.save();
        ctx.translate(mx, my);
        ctx.rotate(a);
        ctx.beginPath();
        ctx.moveTo(5.2 * u, 0);
        ctx.lineTo(-3.6 * u, 4.4 * u);
        ctx.lineTo(-3.6 * u, -4.4 * u);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(mx, my, 3.3 * u, 0, TAU);
        ctx.fill();
        ctx.stroke();
      }
    }
    // The leader goes on top: a paper-backed double ring, or a ringed tick on the rim.
    if (leadSeen) {
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.arc(leadX, leadY, 8.6 * u, 0, TAU);
      ctx.fillStyle = PAPER;
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(leadX, leadY, 5.8 * u, 0, TAU);
      ctx.lineWidth = 1.2;
      ctx.stroke();
      if (leadRim) {
        const a = Math.atan2(leadY - cy, leadX - cx);
        ctx.save();
        ctx.translate(leadX, leadY);
        ctx.rotate(a);
        ctx.beginPath();
        ctx.moveTo(4.6 * u, 0);
        ctx.lineTo(-3.2 * u, 3.8 * u);
        ctx.lineTo(-3.2 * u, -3.8 * u);
        ctx.closePath();
        ctx.fillStyle = leadColor;
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(leadX, leadY, 3.5 * u, 0, TAU);
        ctx.fillStyle = leadColor;
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }
    }
    if (live && you.alive) {
      ctx.fillStyle = you.color;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.2;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(you.heading);
      ctx.beginPath();
      ctx.moveTo(6.6 * u, 0);
      ctx.lineTo(-4.4 * u, 4 * u);
      ctx.lineTo(-4.4 * u, -4 * u);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      if (you.id === sim.leaderId) {
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(cx, cy, 8.8 * u, 0, TAU);
        ctx.stroke();
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(cx, cy, 11.2 * u, 0, TAU);
        ctx.stroke();
      }
    }
    ctx.restore();
    ctx.fillStyle = INK;
    ctx.font = "700 12px Kalam, cursive";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("N", cx, cy - r + 9);
    const gi = Math.floor(this.gx / CHUNK);
    const gj = Math.floor(this.gy / CHUNK);
    ctx.font = "700 13px Kalam, cursive";
    ctx.textAlign = "right";
    ctx.fillStyle = "rgba(42,33,24,0.78)";
    ctx.fillText(sectorName(gi, gj), cx + r, cy - r - 9);
  }

  drawOffscreen(ctx, sim, alpha) {
    const ps = sim.planes;
    const player = sim.player;
    let n = 0;
    const idx = this.offI;
    const dist = this.offD;
    let leadAt = -1;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      if (!p.joined || !p.alive || p.isPlayer) continue;
      const x = lerp(p.px, p.x, alpha);
      const y = lerp(p.py, p.y, alpha);
      const z = this.viewZoom();
      const sx = (x - this.camX) * z + this.w * 0.5;
      const sy = (y - this.camY) * z + this.h * 0.5;
      if (sx > 24 && sy > 24 && sx < this.w - 24 && sy < this.h - 24) continue;
      if (p.id === sim.leaderId) leadAt = i;
      const dx = x - player.x;
      const dy = y - player.y;
      const d2 = dx * dx + dy * dy;
      if (n < 4) {
        idx[n] = i;
        dist[n] = d2;
        n++;
      } else {
        let worst = 0;
        for (let k = 1; k < 4; k++) if (dist[k] > dist[worst]) worst = k;
        if (d2 < dist[worst]) {
          idx[worst] = i;
          dist[worst] = d2;
        }
      }
    }
    // The leader always gets an arrow, even when four others are closer.
    if (leadAt >= 0) {
      let have = false;
      for (let k = 0; k < n; k++) if (idx[k] === leadAt) have = true;
      if (!have) {
        let worst = 0;
        for (let k = 1; k < n; k++) if (dist[k] > dist[worst]) worst = k;
        idx[worst] = leadAt;
      }
    }
    for (let k = 0; k < n; k++) {
      const p = ps[idx[k]];
      const x = lerp(p.px, p.x, alpha);
      const y = lerp(p.py, p.y, alpha);
      const z = this.viewZoom();
      const sx = (x - this.camX) * z + this.w * 0.5;
      const sy = (y - this.camY) * z + this.h * 0.5;
      const ang = Math.atan2(sy - this.h * 0.5, sx - this.w * 0.5);
      const hw = this.w * 0.5 - 32;
      const hh = this.h * 0.5 - 32;
      const ac = Math.abs(Math.cos(ang));
      const as = Math.abs(Math.sin(ang));
      const tx = ac < 0.001 ? 1e6 : hw / ac;
      const ty = as < 0.001 ? 1e6 : hh / as;
      const t = tx < ty ? tx : ty;
      const px = this.w * 0.5 + Math.cos(ang) * t;
      const py = this.h * 0.5 + Math.sin(ang) * t;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(ang);
      ctx.fillStyle = p.color;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(9, 0);
      ctx.lineTo(-7, 5.5);
      ctx.lineTo(-7, -5.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (p.id === sim.leaderId) {
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        ctx.arc(0, 0, 13, 0.35, TAU - 0.35);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  /** A small inked crown over the leader's name. */
  drawCrown(ctx, x, y, z) {
    const u = 1 / z;
    ctx.save();
    ctx.strokeStyle = INK;
    ctx.fillStyle = "#e4c37a";
    ctx.lineWidth = 1.4 * u;
    ctx.beginPath();
    ctx.moveTo(x - 8 * u, y + 3 * u);
    ctx.lineTo(x - 9 * u, y - 5 * u);
    ctx.lineTo(x - 4 * u, y - 1 * u);
    ctx.lineTo(x + 0.4 * u, y - 7 * u);
    ctx.lineTo(x + 4.2 * u, y - 1.4 * u);
    ctx.lineTo(x + 9 * u, y - 5.4 * u);
    ctx.lineTo(x + 8.2 * u, y + 3.2 * u);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  /** Big radar bottom-right on desktop; a smaller one top-left on phones and pads. */
  placeMap(pads) {
    if (!pads && this.w >= 860 && this.h >= 560) {
      this.mapR = 58;
      this.mapX = this.w - 18 - 58;
      this.mapY = this.h - 18 - 58;
      return true;
    }
    const now = performance.now();
    if (!this.slotBox || now - this.slotAt > 500) {
      const slot = document.getElementById("radarSlot");
      this.slotBox = slot && slot.offsetParent ? slot.getBoundingClientRect() : { width: 0, height: 0, left: 0, top: 0 };
      this.slotAt = now;
    }
    const box = this.slotBox;
    if (box.width < 40) return false;
    const r = Math.min(box.width, box.height) * 0.5;
    this.mapR = r;
    this.mapX = box.left + box.width * 0.5;
    this.mapY = box.top + box.height * 0.5;
    return true;
  }

  viewZoom() {
    return this.zoom * (1 - this.burnZoom * 0.04);
  }

  advanceBurn(dt, burning) {
    const target = !this.reduced && burning ? 1 : 0;
    this.burnZoom += (target - this.burnZoom) * Math.min(1, dt * 9);
  }

  near(x, y, margin) {
    const z = this.viewZoom();
    const sx = (x - this.camX) * z + this.w * 0.5;
    const sy = (y - this.camY) * z + this.h * 0.5;
    return sx > -margin && sy > -margin && sx < this.w + margin && sy < this.h + margin;
  }
}
