/** Shared math. No allocations; callers pass numbers and receive numbers. */

export const TAU = Math.PI * 2;

export function clamp(v, a, b) {
  return v < a ? a : v > b ? b : v;
}

/** Shortest signed delta from `from` to `to`, in (-PI, PI]. */
export function angDiff(to, from) {
  let d = to - from;
  d = ((d + Math.PI) % TAU + TAU) % TAU - Math.PI;
  return d;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function lerpAng(from, to, t) {
  return from + angDiff(to, from) * t;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Heading that meets a moving target with a constant-speed projectile.
 * Falls back to aiming at the target's current position.
 */
export function interceptHeading(sx, sy, tx, ty, tvx, tvy, shotSpeed) {
  const rx = tx - sx;
  const ry = ty - sy;
  const a = tvx * tvx + tvy * tvy - shotSpeed * shotSpeed;
  const b = 2 * (rx * tvx + ry * tvy);
  const c = rx * rx + ry * ry;
  let tHit = 0.25;
  if (Math.abs(a) < 1e-4) {
    if (Math.abs(b) > 1e-4) tHit = -c / b;
  } else {
    const disc = b * b - 4 * a * c;
    if (disc >= 0) {
      const s = Math.sqrt(disc);
      const t1 = (-b - s) / (2 * a);
      const t2 = (-b + s) / (2 * a);
      if (t1 > 0.02 && t2 > 0.02) tHit = t1 < t2 ? t1 : t2;
      else if (t1 > 0.02) tHit = t1;
      else if (t2 > 0.02) tHit = t2;
    }
  }
  if (tHit < 0.02) tHit = 0.02;
  if (tHit > 1.15) tHit = 1.15;
  return Math.atan2(ty + tvy * tHit - sy, tx + tvx * tHit - sx);
}
