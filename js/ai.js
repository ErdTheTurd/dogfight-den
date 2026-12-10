/**
 * Bot steering. Writes onto the plane: steer, wantFire, wantBurn, brake, desired.
 * No per-call allocations. Personalities are weights from content.js.
 */

import { angDiff, clamp, interceptHeading, lerpAng } from "./math.js";
import { GUN, LEASH_R } from "./content.js";

const THREAT_R2 = 230 * 230;
/** Title-screen bots stay in the frame the camera drifts over. */
const TITLE_LEASH = 900;
/** Targets this far from the action are worth less than ones near it. */
const FAR_TARGET2 = 1100 * 1100;

/** Heading from the bot to the action (the player in a sortie). */
function homeward(sim, p) {
  return Math.atan2(sim.ay - p.y, sim.ax - p.x);
}

function fromAction2(sim, x, y) {
  const dx = x - sim.ax;
  const dy = y - sim.ay;
  return dx * dx + dy * dy;
}

export function updateBot(sim, p, dt, diff) {
  p.aimT -= dt;

  // The sky has no edge, so bots that wander off the action fly back to it.
  const leash = sim.player && sim.player.joined ? LEASH_R : TITLE_LEASH;
  if (fromAction2(sim, p.x, p.y) > leash * leash) {
    p.dodgeT = 0;
    p.steer = clamp(angDiff(homeward(sim, p), p.heading) / 0.3, -1, 1);
    p.wantBurn = true;
    p.wantFire = false;
    p.brake = false;
    return;
  }

  if (p.dodgeT > 0) {
    p.dodgeT -= dt;
    p.steer = clamp(angDiff(p.dodgeHeading, p.heading) / 0.26, -1, 1);
    p.wantBurn = true;
    p.wantFire = false;
    p.brake = false;
    return;
  }

  if (p.persona.dodge > 0.2 && p.dodgeCd <= 0 && findThreat(sim, p)) {
    const chance = p.persona.dodge * (0.32 + diff * 0.22) * (1 - diff * 0.3);
    if (sim.rng() < chance) {
      const cross = p.thVx * (p.y - p.thY) - p.thVy * (p.x - p.thX);
      const side = cross >= 0 ? 1 : -1;
      const th = Math.atan2(p.thVy, p.thVx);
      p.dodgeHeading = th + side * 1.65;
      p.dodgeT = 0.16 + p.persona.dodge * 0.16;
      p.dodgeCd = Math.max(0.2, 0.72 - diff * 0.3 - p.persona.dodge * 0.12);
      p.steer = clamp(angDiff(p.dodgeHeading, p.heading) / 0.26, -1, 1);
      p.wantBurn = true;
      p.wantFire = false;
      p.brake = false;
      return;
    }
    p.dodgeCd = 0.1;
  } else if (p.dodgeCd > 0) {
    p.dodgeCd -= dt;
  }

  p.think -= dt;
  if (p.think <= 0) {
    p.think = 0.09 + (1 - diff) * 0.14;
    think(sim, p, diff);
  }

  p.steer = clamp(angDiff(p.desired, p.heading) / 0.46, -1, 1);
}

function think(sim, p, diff) {
  const per = p.persona;
  const target = pickTarget(sim, p, diff);
  p.targetId = target ? target.id : 0;

  let crate = null;
  let crateD = 1e9;
  if (per.grab > 0.35) {
    const crates = sim.crates;
    for (let i = 0; i < crates.length; i++) {
      const c = crates[i];
      if (!c.active) continue;
      const dx = c.x - p.x;
      const dy = c.y - p.y;
      const dd = dx * dx + dy * dy;
      if (dd < crateD) {
        crateD = dd;
        crate = c;
      }
    }
  }

  if (!target && !crate) {
    p.desired = patrol(sim, p, 0.55);
    p.wantFire = false;
    p.wantBurn = false;
    p.brake = false;
    return;
  }

  const enemyNear = target ? Math.hypot(target.x - p.x, target.y - p.y) : 9999;

  if (target && per.fear > 0.75 && (p.hp < 48 || enemyNear < 310)) {
    const away = Math.atan2(p.y - target.y, p.x - target.x);
    p.desired = away + p.orbit * 0.5;
    p.wantBurn = true;
    p.brake = false;
    const nose = Math.atan2(target.y - p.y, target.x - p.x);
    p.wantFire = enemyNear < 560 && Math.abs(angDiff(nose, p.heading)) < 0.5;
    return;
  }

  if (crate && per.grab > 0.65 && crateD < 980 * 980 && enemyNear > 300) {
    p.desired = Math.atan2(crate.y - p.y, crate.x - p.x);
    p.wantFire = false;
    p.wantBurn = crateD > 340 * 340;
    p.brake = false;
    return;
  }

  if (!target) {
    p.desired = patrol(sim, p, 0.45);
    p.wantFire = false;
    p.wantBurn = false;
    p.brake = false;
    return;
  }

  const dx = target.x - p.x;
  const dy = target.y - p.y;
  const dist = Math.hypot(dx, dy) || 1;
  const tvx = Math.cos(target.heading) * target.speed;
  const tvy = Math.sin(target.heading) * target.speed;
  const shot = p.gunMod === GUN.LASER ? 980 : p.gunMod === GUN.FLAK ? 380 : 860;
  let aim = interceptHeading(p.x, p.y, target.x, target.y, tvx, tvy, shot);
  if (p.aimT <= 0) {
    const spread = (0.22 * (1 - diff) + 0.015) * (1.15 - per.lead * 0.35);
    p.aimErr = (sim.rng() * 2 - 1) * spread;
    p.aimT = 0.3 + (1 - diff) * 0.22 + sim.rng() * 0.16;
  }
  aim += p.aimErr;

  const to = Math.atan2(dy, dx);
  let desired;

  if (per.fear > 0.75) {
    if (dist < 460) desired = to + Math.PI + p.orbit * 0.35;
    else if (dist > 680) desired = aim;
    else desired = to + p.orbit * 1.2;
  } else if (per.dodge > 0.85) {
    const orbit = (dist < 500 ? 0.62 : 0.22) * (1 - diff * 0.55);
    if (dist < 150) desired = to + p.orbit * 1.1;
    else desired = lerpAng(aim, to + p.orbit * 0.9, orbit);
  } else if (per.chase > 0.85) {
    desired = dist < 160 ? to + p.orbit * 0.8 : aim;
  } else if (dist < per.range * 0.6) {
    desired = to + p.orbit * 0.9;
  } else {
    desired = aim;
  }

  p.desired = desired;
  p.brake = dist < 170 && (per.dodge > 0.6 || per.chase > 0.85);
  const align = Math.abs(angDiff(aim, p.heading));
  const cone = 0.16 + (1 - diff) * 0.14 + (1 - per.lead) * 0.04;
  p.wantFire = dist < 660 && align < cone && target.invuln <= 0;
  p.wantBurn = false;
  if (per.fear < 0.8 && dist > 300 && align < 0.55) p.wantBurn = true;
  if (per.chase > 0.9 && dist > 220 && align < 0.4) p.wantBurn = true;
}

/** Circle near the action; drift back toward it when farther than a screen away. */
function patrol(sim, p, bend) {
  if (fromAction2(sim, p.x, p.y) > 520 * 520) return lerpAng(p.heading + bend * p.orbit, homeward(sim, p), 0.7);
  return p.heading + bend * p.orbit;
}

function pickTarget(sim, p, diff) {
  let best = null;
  let bestS = 1e18;
  const planes = sim.planes;
  for (let i = 0; i < planes.length; i++) {
    const o = planes[i];
    if (!o.joined || !o.alive || o.id === p.id || o.invuln > 0) continue;
    const dx = o.x - p.x;
    const dy = o.y - p.y;
    const d2 = dx * dx + dy * dy;
    if (o.hidden && d2 > 250 * 250) continue;
    let s = d2;
    if (!o.isPlayer && fromAction2(sim, o.x, o.y) > FAR_TARGET2) s *= 3;
    if (p.persona.chase > 0.9) s -= o.score * 50;
    if (o.isPlayer) {
      const bias = 0.62 - 0.12 * diff;
      s = s < 0 ? s / bias : s * bias;
    }
    if (s < bestS) {
      bestS = s;
      best = o;
    }
  }
  return best;
}

/** Writes the nearest closing bullet or missile onto p.th*. Returns false if none. */
function findThreat(sim, p) {
  let bestD = THREAT_R2;
  let found = false;
  const bullets = sim.bullets;
  for (let i = 0; i < bullets.n; i++) {
    const b = bullets.arr[i];
    if (b.owner === p.id) continue;
    const dx = p.x - b.x;
    const dy = p.y - b.y;
    const d2 = dx * dx + dy * dy;
    if (d2 > bestD || d2 < 9) continue;
    if (dx * b.vx + dy * b.vy < 60) continue;
    const sp = Math.hypot(b.vx, b.vy) + 0.001;
    const cross = Math.abs(dx * b.vy - dy * b.vx) / sp;
    if (cross > p.radius + 30) continue;
    bestD = d2;
    found = true;
    p.thX = b.x;
    p.thY = b.y;
    p.thVx = b.vx;
    p.thVy = b.vy;
  }
  const missiles = sim.missiles;
  for (let i = 0; i < missiles.n; i++) {
    const m = missiles.arr[i];
    if (m.owner === p.id) continue;
    const vx = Math.cos(m.heading) * m.speed;
    const vy = Math.sin(m.heading) * m.speed;
    const dx = p.x - m.x;
    const dy = p.y - m.y;
    const d2 = dx * dx + dy * dy;
    if (d2 > bestD || d2 < 9) continue;
    if (dx * vx + dy * vy < 40) continue;
    const sp = Math.hypot(vx, vy) + 0.001;
    const cross = Math.abs(dx * vy - dy * vx) / sp;
    if (cross > p.radius + 34) continue;
    bestD = d2;
    found = true;
    p.thX = m.x;
    p.thY = m.y;
    p.thVx = vx;
    p.thVy = vy;
  }
  return found;
}
