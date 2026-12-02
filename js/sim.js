/**
 * Authoritative world. No DOM, canvas, or audio.
 * Call step(dt, input) once per tick. `input` is null when the player
 * is not flying (title, pause is simply "don't call step", death).
 */

import { updateBot } from "./ai.js";
import {
  ARENA_R,
  CRATE,
  GUN,
  GUN_TIME,
  PERSONA,
  PLANE_HP,
  PLANE_R,
  PLAYER_LOOK,
  ROSTER,
  SPEED_MUL,
  TRAIL,
  TURN_MUL,
  WARN_R,
} from "./content.js";
import { upgradeStats } from "./catalog.js";
import { angDiff, clamp, mulberry32 } from "./math.js";

export { ARENA_R, WARN_R };

export const EV_HIT = 1;
export const EV_KILL = 2;
export const EV_PICKUP = 3;
export const EV_BOOM = 4;
export const EV_POP = 5;
export const EV_MISSILE = 6;

const BASE_SPEED = 460;
const MAX_AV = 3.25;
const AV_ACCEL = 13.5;

/** A U-turn sits on the ±π branch cut. Commit to the inward side so the sign cannot chatter. */
function stableErr(err, p) {
  if (err < 2.7 && err > -2.7) return err;
  const side = angDiff(Math.atan2(-p.y, -p.x), p.heading);
  if (side > 0) return err < 0 ? -err : err;
  if (side < 0) return err > 0 ? -err : err;
  return p.angVel < 0 ? -Math.abs(err) : Math.abs(err);
}
const BULLETS_MAX = 320;
const MISSILES_MAX = 28;
const MINES_MAX = 22;
const EV_MAX = 96;
const FEED_MAX = 5;
const CRATE_MAX = 4;
const CLOUDS = 8;

const SPREAD = [-0.32, -0.16, 0, 0.16, 0.32];

function makeBullet() {
  return {
    x: 0, y: 0, px: 0, py: 0,
    vx: 0, vy: 0, life: 0, dmg: 0, r: 0, owner: 0, kind: 0,
  };
}

function makeMissile() {
  return {
    x: 0, y: 0, px: 0, py: 0,
    heading: 0, pHeading: 0, speed: 0, life: 0, dmg: 0, owner: 0, target: 0,
  };
}

function makeMine() {
  return { x: 0, y: 0, life: 0, arm: 0, owner: 0 };
}

class Pool {
  constructor(make, max) {
    this.arr = new Array(max);
    for (let i = 0; i < max; i++) this.arr[i] = make();
    this.n = 0;
    this.max = max;
  }

  alloc() {
    if (this.n >= this.max) return null;
    return this.arr[this.n++];
  }

  freeAt(i) {
    const last = this.n - 1;
    const a = this.arr;
    const tmp = a[i];
    a[i] = a[last];
    a[last] = tmp;
    this.n = last;
  }

  clear() {
    this.n = 0;
  }
}

function makePlane(id) {
  return {
    id,
    joined: false,
    isPlayer: false,
    name: "",
    persona: PERSONA.hunter,
    color: PLAYER_LOOK.color,
    accent: PLAYER_LOOK.accent,
    trim: PLAYER_LOOK.trim,
    mark: 0,
    trailInk: "",
    maxHp: PLANE_HP,
    speedMul: 1,
    turnMul: 1,
    x: 0, y: 0, px: 0, py: 0,
    heading: 0, pHeading: 0,
    angVel: 0, bank: 0, speed: BASE_SPEED,
    hp: PLANE_HP, alive: false, respawn: 0, invuln: 0, radius: PLANE_R,
    score: 0, kills: 0, deaths: 0, streak: 0, bestStreak: 0,
    lifeKills: 0, lifeScore: 0,
    lastLifeKills: 0, lastLifeScore: 0, lastStreak: 0,
    lastKiller: "", lastKillerColor: "#241c16", lastPts: 0, deathCause: "",
    fuel: 1, burning: false, burnRamp: 0, burnCut: 0,
    gunMod: 0, weaponT: 0, shieldT: 0, shieldHp: 0, overT: 0,
    flyAt: 0,
    fireCd: 0, missileCd: 0, mineCd: 0,     flash: 0, hitFlash: 0,
    laserOn: false, laserLen: 0,
    hidden: false, edge: 0, rimCue: 0, outside: false,
    lastHitBy: 0, lastHitT: 0, sparkT: 0, edgeSpark: 0, ramCd: 0,
    steer: 0, wantFire: false, wantBurn: false, brake: false,
    desired: 0, dodgeT: 0, dodgeCd: 0, dodgeHeading: 0, orbit: 1,
    think: 0, aimErr: 0, aimT: 0, targetId: 0,
    thX: 0, thY: 0, thVx: 0, thVy: 0,
    trail: new Float32Array(TRAIL * 2),
    trailI: 0, trailN: 0, trailAcc: 0,
  };
}

function makeCrate() {
  return { active: false, x: 0, y: 0, type: 1, life: 0, max: 8 };
}

export class GameSim {
  constructor(seed) {
    this.rng = mulberry32(seed == null ? (Math.random() * 1e9) >>> 0 : seed >>> 0);
    this.time = 0;
    this.combatTime = 0;
    this.started = false;
    this.player = null;
    this.planes = [];
    this.bullets = new Pool(makeBullet, BULLETS_MAX);
    this.missiles = new Pool(makeMissile, MISSILES_MAX);
    this.mines = new Pool(makeMine, MINES_MAX);
    this.crates = [];
    this.clouds = [];
    this.ev = [];
    this.seq = 0;
    this.evW = 0;
    this.feed = [];
    this.feedI = 0;
    this.crateT = 1.2;
    this.recruitT = 2;
    this.diff = 0.28;
    this._chaseCap = 0;
    this._chaseOn = false;
    this._chaseErr = 0;
    this._build();
  }

  _build() {
    const n = 1 + 8;
    for (let i = 0; i < n; i++) this.planes.push(makePlane(i + 1));
    this.player = this.planes[0];
    this.player.isPlayer = true;
    for (let i = 0; i < CRATE_MAX; i++) this.crates.push(makeCrate());
    for (let i = 0; i < CLOUDS; i++) {
      this.clouds.push({ x: 0, y: 0, rx: 100, ry: 60, vx: 0, vy: 0, rot: 0, co: 1, si: 0 });
    }
    for (let i = 0; i < EV_MAX; i++) {
      this.ev.push({ seq: 0, type: 0, x: 0, y: 0, a: 0, b: 0, c: 0 });
    }
    for (let i = 0; i < FEED_MAX; i++) {
      this.feed.push({ killer: "", kcol: "#241c16", victim: "", vcol: "#241c16", t: 0 });
    }
    this._seatBots();
    this._scatterClouds();
    this._openTitle();
  }

  _seatBots() {
    // Vesper always flies. The other seats are a shuffle of the rest.
    const order = [0];
    const rest = [];
    for (let i = 1; i < ROSTER.length; i++) rest.push(i);
    for (let i = rest.length - 1; i > 0; i--) {
      const j = (this.rng() * (i + 1)) | 0;
      const tmp = rest[i];
      rest[i] = rest[j];
      rest[j] = tmp;
    }
    for (let i = 0; i < rest.length; i++) order.push(rest[i]);

    for (let s = 0; s < 8; s++) {
      const look = ROSTER[order[s]];
      const p = this.planes[s + 1];
      const per = PERSONA[look.persona];
      p.name = look.name;
      p.persona = per;
      p.color = look.color;
      p.accent = look.accent;
      p.trim = look.trim;
      p.mark = look.mark;
      p.speedMul = SPEED_MUL[per.id];
      p.turnMul = TURN_MUL[per.id];
      p.orbit = (s & 1) === 0 ? 1 : -1;
      p.isPlayer = false;
    }

    const you = this.player;
    you.color = PLAYER_LOOK.color;
    you.accent = PLAYER_LOOK.accent;
    you.trim = PLAYER_LOOK.trim;
    you.mark = PLAYER_LOOK.mark;
    you.trailInk = "";
    you.persona = PERSONA.ace;
    you.speedMul = 1;
    you.turnMul = 1.02;
    you.orbit = 1;
    you.name = "Redtail";
    this._paintPlayer();
  }

  applyLoadout(skin, kit, extra) {
    this.skin = skin || null;
    this.kit = kit || null;
    const stats = upgradeStats(extra && extra.ups);
    this.speedBonus = stats.speedMul;
    this.turnBonus = stats.turnMul;
    const tierOf = (id) => {
      const n = extra && extra.ups ? (extra.ups[id] | 0) : 0;
      return n < 0 ? 0 : n > 3 ? 3 : n;
    };
    this.engineTier = tierOf("engine");
    this.agilityTier = tierOf("agility");
    this.armorTier = tierOf("armor");
    this.gunsTier = tierOf("guns");
    this.playerPower = (this.engineTier + this.agilityTier + this.armorTier + this.gunsTier + tierOf("magnet")) / 15;
    this.hpBonus = stats.hpMul;
    this.fireBonus = stats.fireMul;
    this.dmgBonus = stats.dmgMul;
    this.magnetR = stats.magnet;
    this.perk = extra && extra.perk ? extra.perk : "none";
    this.trailStyle = extra && extra.trail ? extra.trail : "cloth";
    this._paintPlayer();
  }

  _paintPlayer() {
    const you = this.player;
    const skin = this.skin;
    if (!you || !skin) return;
    you.color = skin.color;
    you.accent = skin.accent;
    you.trim = skin.trim;
    you.mark = skin.mark | 0;
    you.engineTier = this.engineTier | 0;
    you.agilityTier = this.agilityTier | 0;
    you.armorTier = this.armorTier | 0;
    you.gunsTier = this.gunsTier | 0;
    you.trailInk = skin.trail || "";
    you.trailStyle = this.trailStyle || "cloth";
  }

  _scatterClouds() {
    for (let i = 0; i < this.clouds.length; i++) {
      const c = this.clouds[i];
      const ang = this.rng() * Math.PI * 2;
      const rad = this.rng() * (ARENA_R - 200);
      c.x = Math.cos(ang) * rad;
      c.y = Math.sin(ang) * rad;
      c.rx = 180 + this.rng() * 120;
      c.ry = 80 + this.rng() * 70;
      const dir = this.rng() * Math.PI * 2;
      const sp = 16 + this.rng() * 22;
      c.vx = Math.cos(dir) * sp;
      c.vy = Math.sin(dir) * sp;
      c.rot = this.rng() * Math.PI;
      c.co = Math.cos(c.rot);
      c.si = Math.sin(c.rot);
    }
  }

  _clearScores(p) {
    p.score = 0;
    p.kills = 0;
    p.deaths = 0;
    p.streak = 0;
    p.bestStreak = 0;
    p.lifeKills = 0;
    p.lifeScore = 0;
    p.lastLifeKills = 0;
    p.lastLifeScore = 0;
    p.lastStreak = 0;
    p.hp = PLANE_HP;
    p.gunMod = 0;
    p.weaponT = 0;
    p.shieldT = 0;
    p.shieldHp = 0;
    p.overT = 0;
    p.alive = false;
    p.burning = false;
    p.laserOn = false;
    p.trailN = 0;
    p.trailI = 0;
  }

  _openTitle() {
    this.started = false;
    this.combatTime = 0;
    this.bullets.clear();
    this.missiles.clear();
    this.mines.clear();
    for (let i = 0; i < this.planes.length; i++) {
      const p = this.planes[i];
      this._clearScores(p);
      p.joined = i > 0 && i <= 6;
      if (p.joined) this.spawnPlane(p, 1.1);
    }
    this.player.joined = false;
    for (let i = 0; i < this.feed.length; i++) this.feed[i].t = 0;
    for (let i = 0; i < this.crates.length; i++) this.crates[i].active = false;
    this.crateT = 0.6;
  }

  /** Fresh match. Seats reshuffle; Vesper keeps the ace's chair. */
  startSortie(name) {
    this._seatBots();
    this.started = true;
    this.combatTime = 0;
    this.bullets.clear();
    this.missiles.clear();
    this.mines.clear();
    for (let i = 0; i < this.planes.length; i++) {
      const p = this.planes[i];
      this._clearScores(p);
      p.joined = i <= 6;
    }
    this.player.joined = true;
    this.player.name = name || "Redtail";
    for (let i = 1; i < this.planes.length; i++) {
      if (this.planes[i].joined) this.spawnPlane(this.planes[i], 1.15);
    }
    if (this.player.joined) this.spawnPlane(this.player, 4.2);
    for (let i = 0; i < this.feed.length; i++) this.feed[i].t = 0;
    for (let i = 0; i < this.crates.length; i++) this.crates[i].active = false;
    this.crateT = 0.4;
    this.recruitT = 3;
    this.diff = 0.22;
  }

  hangar() {
    this._openTitle();
  }

  forceRespawn(p) {
    if (!p || p.alive || !p.joined) return;
    if (p.isPlayer && p.respawn > p.flyAt) return;
    this.spawnPlane(p, p.isPlayer ? 4 : 1.1);
  }

  spawnPlane(p, invuln) {
    let x = 0;
    let y = 0;
    let aimed = false;
    let aimX = 0;
    let aimY = 0;
    if (p.isPlayer) {
      const ps = this.planes;
      for (let i = 0; i < ps.length; i++) {
        const o = ps[i];
        if (o === p || !o.alive || !o.joined) continue;
        aimX = o.x;
        aimY = o.y;
        aimed = true;
        break;
      }
    }
    const playerCap = WARN_R * 0.69;
    for (let k = 0; k < 16; k++) {
      const ang = this.rng() * Math.PI * 2;
      let rad;
      if (p.isPlayer && aimed) {
        const dist = 380 + this.rng() * 120;
        x = aimX + Math.cos(ang) * dist;
        y = aimY + Math.sin(ang) * dist;
      } else {
        rad = p.isPlayer ? 120 + this.rng() * (playerCap * 0.55) : 70 + this.rng() * (ARENA_R * 0.36);
        x = Math.cos(ang) * rad;
        y = Math.sin(ang) * rad;
      }
      if (p.isPlayer) {
        const r = Math.hypot(x, y);
        if (r > playerCap) {
          x *= playerCap / r;
          y *= playerCap / r;
        }
      }
      let ok = true;
      for (let i = 0; i < this.planes.length; i++) {
        const o = this.planes[i];
        if (!o.alive || o === p) continue;
        const dx = o.x - x;
        const dy = o.y - y;
        if (dx * dx + dy * dy < 320 * 320) {
          ok = false;
          break;
        }
      }
      if (ok) break;
    }
    if (p.isPlayer) {
      const ps = this.planes;
      for (let guard = 0; guard < 5; guard++) {
        let nearest = null;
        let nd = 300;
        for (let i = 0; i < ps.length; i++) {
          const o = ps[i];
          if (o === p || !o.alive) continue;
          const d = Math.hypot(x - o.x, y - o.y);
          if (d < nd) {
            nd = d;
            nearest = o;
          }
        }
        if (!nearest) break;
        const d = nd < 1 ? 1 : nd;
        let px = nearest.x + ((x - nearest.x) / d) * 360;
        let py = nearest.y + ((y - nearest.y) / d) * 360;
        const r = Math.hypot(px, py);
        if (r > playerCap) {
          const il = Math.hypot(nearest.x, nearest.y) || 1;
          px = nearest.x - (nearest.x / il) * 360;
          py = nearest.y - (nearest.y / il) * 360;
          const r2 = Math.hypot(px, py);
          if (r2 > playerCap) {
            px *= playerCap / r2;
            py *= playerCap / r2;
          }
        }
        x = px;
        y = py;
      }
      const cap = WARN_R * 0.7;
      const rr = Math.hypot(x, y);
      if (rr > cap) {
        x *= cap / rr;
        y *= cap / rr;
      }
    }
    p.x = p.px = x;
    p.y = p.py = y;
    const out = Math.hypot(x, y);
    let heading;
    if (p.isPlayer && aimed) heading = Math.atan2(aimY - y, aimX - x);
    else if (!p.isPlayer && out <= 240) heading = this.rng() * Math.PI * 2;
    else heading = Math.atan2(-y, -x);
    heading += (this.rng() - 0.5) * (p.isPlayer ? 0.25 : 1.1);
    p.heading = p.pHeading = heading;
    p.angVel = 0;
    p.bank = 0;
    p.speed = BASE_SPEED;
    let hp = p.isPlayer && this.kit ? this.kit.hp : PLANE_HP;
    if (p.isPlayer) hp = Math.round(hp * (this.hpBonus || 1));
    p.maxHp = hp;
    p.hp = p.maxHp;
    p.alive = true;
    p.invuln = invuln == null ? 1.6 : invuln;
    p.respawn = 0;
    p.fuel = 1;
    p.burning = false;
    p.burnRamp = 0;
    p.burnCut = 0;
    p.gunMod = 0;
    p.weaponT = 0;
    p.startGun = false;
    if (p.isPlayer && this.perk && this.perk !== "none") {
      const gun = this.perk === "spread" ? 1
        : this.perk === "missile" ? 2
        : this.perk === "laser" ? 3
        : this.perk === "flak" ? 4
        : this.perk === "mine" ? 5
        : 0;
      if (gun) {
        p.gunMod = gun;
        p.weaponT = 10;
        p.startGun = true;
      }
    }
    p.shieldT = 0;
    p.shieldHp = 0;
    p.overT = 0;
    p.fireCd = 0.25;
    p.missileCd = 0.4;
    p.mineCd = 0.4;
    p.flash = 0;
    p.laserOn = false;
    p.laserLen = 0;
    p.hidden = false;
    p.edge = 0;
    p.rimCue = 0;
    p.outside = false;
    p.ramCd = 0.4;
    p.dodgeT = 0;
    p.dodgeCd = 0.3;
    p.think = 0.05;
    p.aimT = 0;
    p.trailN = 0;
    p.trailI = 0;
    p.trailAcc = 0;
    p.wantFire = false;
    p.wantBurn = false;
    p.brake = false;
    p.steer = 0;
  }

  planeById(id) {
    if (!id) return null;
    const ps = this.planes;
    for (let i = 0; i < ps.length; i++) if (ps[i].id === id) return ps[i];
    return null;
  }

  difficulty() {
    if (!this.started) return 0.32;
    const s = Math.min(1, this.player.score / 1400);
    const streak = Math.min(1, this.player.streak / 5);
    const t = Math.min(1, this.combatTime / 90);
    const base = 0.16 + s * 0.34 + t * 0.3 + streak * 0.18;
    return Math.min(1, base + (this.playerPower || 0) * 0.16);
  }

  step(dt, input) {
    this.time += dt;
    if (this.started) this.combatTime += dt;
    this.diff = this.difficulty();
    this._clouds(dt);
    this._crates(dt);
    this._recruit(dt);
    this._mines(dt);
    this._missiles(dt);
    this._bullets(dt);
    this._planes(dt, input);
    this._rams(dt);
    this._pickups(dt);
  }

  emit(type, x, y, a, b, c) {
    const e = this.ev[this.evW];
    e.seq = ++this.seq;
    e.type = type;
    e.x = x;
    e.y = y;
    e.a = a;
    e.b = b;
    e.c = c;
    this.evW++;
    if (this.evW === EV_MAX) this.evW = 0;
  }

  _pushFeed(killer, kcol, victim, vcol) {
    const f = this.feed[this.feedI];
    f.killer = killer;
    f.kcol = kcol;
    f.victim = victim;
    f.vcol = vcol;
    f.t = this.time;
    this.feedI++;
    if (this.feedI === FEED_MAX) this.feedI = 0;
  }

  hurt(p, dmg, attackerId, x, y, cause, spark) {
    if (!p.alive || p.invuln > 0 || dmg <= 0) return false;
    if (p.shieldT > 0 && p.shieldHp > 0) {
      const absorb = dmg < p.shieldHp ? dmg : p.shieldHp;
      p.shieldHp -= absorb;
      dmg -= absorb;
      if (p.shieldHp <= 0) {
        p.shieldT = 0;
        p.shieldHp = 0;
      }
      if (dmg <= 0) {
        if (spark) this.emit(EV_HIT, x, y, p.id, attackerId || 0, 1);
        return false;
      }
    }
    p.hp -= dmg;
    if (attackerId && attackerId !== p.id) {
      p.lastHitBy = attackerId;
      p.lastHitT = this.time;
    }
    if (spark) {
      this.emit(EV_HIT, x, y, p.id, attackerId || 0, dmg);
      if (dmg > 3) p.hitFlash = 0.08;
      if (p.armorTier > 0) p.scuff = 0.35;
    }
    if (p.hp <= 0) this.kill(p, attackerId, cause);
    return true;
  }

  kill(victim, attackerId, cause) {
    if (!victim.alive) return;
    victim.alive = false;
    victim.hp = 0;
    victim.deaths += 1;
    victim.lastStreak = victim.streak;
    victim.streak = 0;
    victim.lastLifeKills = victim.lifeKills;
    victim.lastLifeScore = victim.lifeScore;
    victim.lifeKills = 0;
    victim.lifeScore = 0;
    victim.gunMod = 0;
    victim.weaponT = 0;
    victim.shieldT = 0;
    victim.shieldHp = 0;
    victim.overT = 0;
    victim.laserOn = false;
    victim.burning = false;
    victim.deathCause = cause || "gun";
    if (victim.isPlayer) {
      victim.respawn = this.reducedMotion ? 0.4 : 0.7;
      victim.flyAt = 0;
    } else {
      victim.respawn = 0.85;
      victim.flyAt = 0;
    }
    const killer = attackerId && attackerId !== victim.id ? this.planeById(attackerId) : null;
    if (killer && killer.joined) {
      killer.streak += 1;
      if (killer.streak > killer.bestStreak) killer.bestStreak = killer.streak;
      const pts = 100 + 25 * Math.min(8, killer.streak - 1);
      killer.kills += 1;
      killer.score += pts;
      killer.lifeKills += 1;
      killer.lifeScore += pts;
      victim.lastKiller = killer.name;
      victim.lastKillerColor = killer.color;
      victim.lastPts = pts;
      this._pushFeed(killer.name, killer.color, victim.name, victim.color);
      this.emit(EV_KILL, victim.x, victim.y, victim.id, killer.id, pts);
    } else {
      victim.lastKiller = victim.deathCause === "edge" ? "the edge" : "a wreck";
      victim.lastKillerColor = "#241c16";
      victim.lastPts = 0;
      this._pushFeed(victim.lastKiller, "#241c16", victim.name, victim.color);
      this.emit(EV_KILL, victim.x, victim.y, victim.id, 0, 0);
    }
  }

  _clouds(dt) {
    const limit = ARENA_R + 240;
    for (let i = 0; i < this.clouds.length; i++) {
      const c = this.clouds[i];
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      if (c.x > limit) c.x = -limit;
      else if (c.x < -limit) c.x = limit;
      if (c.y > limit) c.y = -limit;
      else if (c.y < -limit) c.y = limit;
    }
  }

  inCloud(x, y) {
    const cs = this.clouds;
    for (let i = 0; i < cs.length; i++) {
      const c = cs[i];
      const dx = x - c.x;
      const dy = y - c.y;
      const lx = (dx * c.co + dy * c.si) / c.rx;
      const ly = (-dx * c.si + dy * c.co) / c.ry;
      if (lx * lx + ly * ly < 0.78) return true;
    }
    return false;
  }

  _crates(dt) {
    for (let i = 0; i < this.crates.length; i++) {
      const c = this.crates[i];
      if (!c.active) continue;
      c.life -= dt;
      if (c.life <= 0) c.active = false;
    }
    this.crateT -= dt;
    if (this.crateT > 0) return;
    this.crateT = 2.5;
    let slot = null;
    for (let i = 0; i < this.crates.length; i++) {
      if (!this.crates[i].active) {
        slot = this.crates[i];
        break;
      }
    }
    if (!slot) return;
    for (let k = 0; k < 8; k++) {
      const ang = this.rng() * Math.PI * 2;
      const rad = 160 + this.rng() * (WARN_R - 280);
      const x = Math.cos(ang) * rad;
      const y = Math.sin(ang) * rad;
      let ok = true;
      for (let i = 0; i < this.crates.length; i++) {
        const o = this.crates[i];
        if (!o.active) continue;
        const dx = o.x - x;
        const dy = o.y - y;
        if (dx * dx + dy * dy < 220 * 220) ok = false;
      }
      if (!ok) continue;
      const roll = this.rng();
      let type = CRATE.SPREAD;
      if (roll > 0.86) type = CRATE.LASER;
      else if (roll > 0.72) type = CRATE.MISSILE;
      else if (roll > 0.58) type = CRATE.FLAK;
      else if (roll > 0.44) type = CRATE.MINE;
      else if (roll > 0.28) type = CRATE.SHIELD;
      else if (roll > 0.14) type = CRATE.OVERDRIVE;
      slot.active = true;
      slot.x = x;
      slot.y = y;
      slot.type = type;
      slot.max = 16;
      slot.life = 16;
      return;
    }
  }

  _recruit(dt) {
    if (!this.started) return;
    this.recruitT -= dt;
    if (this.recruitT > 0) return;
    this.recruitT = 1.5;
    let have = 0;
    for (let i = 1; i < this.planes.length; i++) if (this.planes[i].joined) have++;
    const want = this.diff > 0.78 ? 8 : this.diff > 0.42 ? 7 : 6;
    if (have >= want) return;
    for (let i = 1; i < this.planes.length; i++) {
      const p = this.planes[i];
      if (p.joined) continue;
      p.joined = true;
      this._clearScores(p);
      this.spawnPlane(p, 1.4);
      return;
    }
  }

  _planes(dt, input) {
    const diff = this.diff;
    const ps = this.planes;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      if (!p.joined) continue;
      if (!p.alive) {
        if (p.isPlayer) {
          if (p.respawn > 0) p.respawn -= dt;
          if (p.respawn < 0) p.respawn = 0;
        } else {
          p.respawn -= dt;
          if (p.respawn <= 0) this.spawnPlane(p, 1.05);
        }
        continue;
      }
      p.px = p.x;
      p.py = p.y;
      p.pHeading = p.heading;
      if (p.invuln > 0) p.invuln -= dt;
      if (p.flash > 0) p.flash -= dt;
      if (p.hitFlash > 0) p.hitFlash -= dt;
      if (p.scuff > 0) p.scuff -= dt;
      if (p.weaponT > 0) {
        p.weaponT -= dt;
        if (p.weaponT <= 0) {
          p.weaponT = 0;
          p.gunMod = 0;
          p.laserOn = false;
          p.startGun = false;
        }
      }
      if (p.shieldT > 0) {
        p.shieldT -= dt;
        if (p.shieldT <= 0) {
          p.shieldT = 0;
          p.shieldHp = 0;
        }
      }
      if (p.overT > 0) p.overT -= dt;
      if (p.ramCd > 0) p.ramCd -= dt;

      let burn = false;
      let brake = false;
      let steer = 0;
      p.rimCue = 0;
      if (p.isPlayer) {
        if (input) {
          burn = !!input.burn;
          brake = !!input.brake;
          if (input.pointer === "touch" || input.pointer === "mouse") {
            const dx = input.aimX - p.x;
            const dy = input.aimY - p.y;
            if (dx * dx + dy * dy > 48 * 48) {
              const desired = Math.atan2(dy, dx);
              let err = stableErr(angDiff(desired, p.heading), p);
              const meaningful = err > 0.22 || err < -0.22;
              if (input.pointer === "touch" || meaningful) {
                // Full stick by about 23°, the same authority a held key has.
                if (err >= 0.4) steer = 1;
                else if (err <= -0.4) steer = -1;
                else steer = err / 0.4;
              }
            }
          } else if (input.pointer === "keys") {
            steer = input.turn || 0;
            if (steer > 1) steer = 1;
            else if (steer < -1) steer = -1;
          }
          if (Math.hypot(p.x, p.y) > WARN_R && (steer > 0.15 || steer < -0.15)) {
            steer = steer > 0 ? 1 : -1;
          }
          this._chaseCap = 0;
          this._chaseOn = false;
          if (p.burnRamp > 0.15) this._burnChase(p);
          if (this._chaseErr < 0.44 && this._chaseErr > -0.44 && this._chaseOn) {
            const bend = clamp(this._chaseErr / 0.4, -1, 1);
            steer = clamp(steer * 0.7 + bend * 0.3, -1, 1);
          }
        }
      } else {
        updateBot(this, p, dt, diff);
        steer = p.steer;
        burn = p.wantBurn;
        brake = p.brake;
      }

      const over = p.overT > 0;
      const kit = p.isPlayer ? this.kit : null;
      const bite = !p.isPlayer && this.started ? (this.playerPower || 0) : 0;
      const maxAV = MAX_AV * p.turnMul * (kit ? kit.turnMul : 1) * (p.isPlayer ? (this.turnBonus || 1) : 1 + bite * 0.1) * (over ? 1.1 : 1) * (brake ? 1.75 * (kit ? kit.brakeMul : 1) : 1);
      const idleStick = steer > -0.04 && steer < 0.04;
      if (idleStick) {
        const settle = 28 * dt;
        if (p.angVel > settle) p.angVel -= settle;
        else if (p.angVel < -settle) p.angVel += settle;
        else p.angVel = 0;
        p.bank *= Math.exp(-dt / 0.05);
        if (p.bank > -0.02 && p.bank < 0.02) p.bank = 0;
      } else {
        const targetAV = steer * maxAV;
        const delta = targetAV - p.angVel;
        const step = AV_ACCEL * (brake ? 1.85 : 1) * dt;
        p.angVel += clamp(delta, -step, step);
        const lean = p.isPlayer ? (this.turnBonus || 1) : 1;
        const bankTarget = clamp(p.angVel / MAX_AV, -1, 1) * (1 + (lean - 1) * 1.55);
        const bankK = 1 - Math.exp(-dt / 0.08);
        p.bank += (bankTarget - p.bank) * bankK;
      }
      p.heading += p.angVel * dt;
      if (p.heading > Math.PI) p.heading -= Math.PI * 2;
      else if (p.heading < -Math.PI) p.heading += Math.PI * 2;

      const drain = kit ? kit.fuelDrain : 1.15;
      const fill = kit ? kit.fuelFill : 2.05;
      const dist = Math.hypot(p.x, p.y);
      const fromRim = WARN_R - dist;
      const radial = dist > 1 ? (p.x * Math.cos(p.heading) + p.y * Math.sin(p.heading)) / dist : 0;
      const pace = p.isPlayer ? (this.speedBonus || 1) : 1;
      const band = 250 * pace;
      if (p.isPlayer && fromRim < band && radial > 0.05) p.burnCut = 1;
      else if (p.burnCut && (fromRim > band + 30 || radial < -0.28)) p.burnCut = 0;
      const burnOut = p.isPlayer && p.burnCut > 0;
      if (burn && p.fuel > 0.03 && !burnOut) {
        p.burnRamp += dt / 0.3;
        if (p.burnRamp > 1) p.burnRamp = 1;
        p.burning = true;
        p.fuel -= dt / drain;
        if (p.fuel < 0) p.fuel = 0;
      } else {
        const drop = burnOut ? dt / (0.1 / pace) : dt / 0.16;
        p.burnRamp -= drop;
        if (p.burnRamp < 0) p.burnRamp = 0;
        p.burning = p.burnRamp > 0.04;
        p.fuel += dt / fill;
        if (p.fuel > 1) p.fuel = 1;
      }

      let spd = BASE_SPEED * p.speedMul * (p.isPlayer ? (this.speedBonus || 1) : 1 + bite * 0.12);
      if (over) spd *= 1.22;
      spd *= 1 + 0.3 * p.burnRamp;
      if (p.isPlayer && this._chaseCap > 0 && spd > this._chaseCap) spd = this._chaseCap;
      if (brake) spd *= 0.38;
      p.speed = spd;
      p.x += Math.cos(p.heading) * spd * dt;
      p.y += Math.sin(p.heading) * spd * dt;

      this._separate(p, dt);
      this._bounds(p, dt);
      if (!p.alive) continue;
      p.hidden = this.inCloud(p.x, p.y);
      this._guns(p, dt);
      this._trail(p);
    }
  }

  _separate(p, dt) {
    let sx = 0;
    let sy = 0;
    const ps = this.planes;
    for (let i = 0; i < ps.length; i++) {
      const o = ps[i];
      if (o === p || !o.alive) continue;
      const dx = p.x - o.x;
      const dy = p.y - o.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > 110 * 110 || d2 < 0.01) continue;
      const d = Math.sqrt(d2);
      const push = (1 - d / 110) * 70;
      sx += (dx / d) * push;
      sy += (dy / d) * push;
    }
    p.x += sx * dt;
    p.y += sy * dt;
  }

  _burnChase(p) {
    let best = null;
    let bestAbs = 0.44;
    let bestD = 0;
    const ps = this.planes;
    for (let i = 0; i < ps.length; i++) {
      const o = ps[i];
      if (!o.alive || o.id === p.id || o.invuln > 0.2) continue;
      const dx = o.x - p.x;
      const dy = o.y - p.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > 720 * 720 || d2 < 40 * 40) continue;
      const err = angDiff(Math.atan2(dy, dx), p.heading);
      const a = err < 0 ? -err : err;
      if (a < bestAbs) {
        bestAbs = a;
        best = o;
        bestD = Math.sqrt(d2);
      }
    }
    if (!best) return;
    const leadT = bestD < 700 ? (bestD / 700) * 0.45 : 0.45;
    const tx = best.x + Math.cos(best.heading) * best.speed * leadT;
    const ty = best.y + Math.sin(best.heading) * best.speed * leadT;
    this._chaseErr = angDiff(Math.atan2(ty - p.y, tx - p.x), p.heading);
    this._chaseOn = true;
    if (bestD < 300) {
      const cap = best.speed * 1.15;
      const floor = BASE_SPEED * p.speedMul;
      this._chaseCap = cap > floor ? cap : floor;
    }
  }

  _bounds(p, dt) {
    let d = Math.hypot(p.x, p.y);
    p.edge = 0;
    p.outside = false;
    if (p.isPlayer) p.rimCue = 0;
    const approach = WARN_R - 220;
    if (d > approach && d >= 1) {
      const inward = Math.atan2(-p.y, -p.x);
      const err = angDiff(inward, p.heading);
      const nx = p.x / d;
      const ny = p.y / d;
      const outward = nx * Math.cos(p.heading) + ny * Math.sin(p.heading);
      const past = d > WARN_R;
      let t = 0;
      if (past) {
        t = (d - WARN_R) / (ARENA_R - WARN_R);
        if (t > 1) t = 1;
        p.edge = t;
        p.outside = true;
        if (p.isPlayer) p.rimCue = 1;
      }
      if (past || p.burnCut || (outward > 0.2 && p.burnRamp > 0.12)) {
        let rate = past ? 2.6 + 2.0 * t : 2.4;
        if (outward > 0.15) rate += 3.1 * outward;
        if (p.burnCut && outward > 0.05) rate += 3.6 * (p.isPlayer ? (this.speedBonus || 1) : 1);
        if (p.isPlayer && this.speedBonus > 1 && outward > 0.05) rate += 8 * (this.speedBonus - 1);
        if (p.burnRamp > 0.15 && outward > 0.1) rate += 1.4 * p.burnRamp;
        const step = rate * dt;
        if (err > step) p.heading += step;
        else if (err < -step) p.heading -= step;
        else p.heading += err;
        if (p.heading > Math.PI) p.heading -= Math.PI * 2;
        else if (p.heading < -Math.PI) p.heading += Math.PI * 2;
      }
    }
    const limit = ARENA_R - 16;
    d = Math.hypot(p.x, p.y);
    if (d > limit) {
      const s = limit / d;
      p.x *= s;
      p.y *= s;
      d = limit;
    }
    if (d <= WARN_R) {
      p.edge = 0;
      p.outside = false;
      if (p.isPlayer) p.rimCue = 0;
    }
  }

  _guns(p, dt) {
    const player = p.isPlayer;
    const want = player || p.wantFire;
    p.laserOn = false;

    if (p.gunMod === GUN.MINE && p.weaponT > 0) {
      p.mineCd -= dt;
      if (p.mineCd <= 0) {
        this._dropMine(p);
        p.mineCd = 0.92;
      }
    }

    if (p.gunMod === GUN.MISSILE && p.weaponT > 0) {
      p.missileCd -= dt;
      if (p.missileCd <= 0 && (player || p.wantFire)) {
        this._launchMissile(p);
        p.missileCd = player ? 0.78 : 0.95;
      }
    }

    if (p.gunMod === GUN.LASER && p.weaponT > 0 && want) {
      p.laserOn = true;
      this._laser(p, dt);
      p.flash = 0.04;
      return;
    }

    if (!want) return;
    p.fireCd -= dt;
    if (p.fireCd > 0) return;
    const over = p.overT > 0;
    if (p.gunMod === GUN.SPREAD && p.weaponT > 0) {
      const nose = this._aimAssist(p, p.heading);
      const fan = p.startGun ? 1.85 : 1;
      for (let i = 0; i < 5; i++) this._shoot(p, nose + SPREAD[i] * fan, 660, 6, 0.5, 3.4, GUN.SPREAD);
      this._arm(p, over ? 0.15 : 0.19);
    } else if (p.gunMod === GUN.FLAK && p.weaponT > 0) {
      for (let i = 0; i < 5; i++) {
        const a = p.heading + (this.rng() - 0.5) * 0.62;
        this._shoot(p, a, 360, 7, 0.4, 4.4, GUN.FLAK);
      }
      this._arm(p, over ? 0.3 : 0.38);
    } else {
      const nose = this._aimAssist(p, p.heading);
      this._shoot(p, nose, p.isPlayer ? 1040 : 760, 10, p.isPlayer ? 0.62 : 0.82, 4.2, GUN.NONE);
      this._arm(p, over ? 0.095 : 0.13);
    }
    p.flash = p.isPlayer ? 0.05 + (this.gunsTier || 0) * 0.018 : 0.05;
  }

  _arm(p, cd) {
    if (p.isPlayer && this.kit) cd *= this.kit.fireMul;
    if (p.isPlayer && this.fireBonus) cd *= this.fireBonus;
    p.fireCd = cd;
  }

  _aimAssist(p, ang) {
    if (!p.isPlayer) return ang;
    let best = 0;
    let found = false;
    let bestAbs = 0.38;
    const ps = this.planes;
    for (let i = 0; i < ps.length; i++) {
      const o = ps[i];
      if (!o.alive || o.id === p.id || o.invuln > 0.3) continue;
      const dx = o.x - p.x;
      const dy = o.y - p.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > 680 * 680 || d2 < 36 * 36) continue;
      const err = angDiff(Math.atan2(dy, dx), ang);
      const a = err < 0 ? -err : err;
      if (a < bestAbs) {
        bestAbs = a;
        best = err;
        found = true;
      }
    }
    if (!found) return ang;
    return ang + best * 0.78;
  }

  _shoot(p, ang, speed, dmg, life, r, kind) {
    const b = this.bullets.alloc();
    if (!b) return;
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    const inherit = 0.28;
    b.x = b.px = p.x + c * 22;
    b.y = b.py = p.y + s * 22;
    b.vx = c * speed + Math.cos(p.heading) * p.speed * inherit;
    b.vy = s * speed + Math.sin(p.heading) * p.speed * inherit;
    b.life = life;
    b.dmg = p.isPlayer && this.dmgBonus ? dmg * this.dmgBonus : dmg;
    b.r = r;
    b.owner = p.id;
    b.kind = kind;
  }

  _laser(p, dt) {
    const reach = 540;
    const c = Math.cos(p.heading);
    const s = Math.sin(p.heading);
    const x0 = p.x + c * 20;
    const y0 = p.y + s * 20;
    let best = reach;
    const ps = this.planes;
    for (let i = 0; i < ps.length; i++) {
      const q = ps[i];
      if (!q.alive || q.id === p.id || q.invuln > 0) continue;
      const vx = c * reach;
      const vy = s * reach;
      const wx = q.x - x0;
      const wy = q.y - y0;
      const l2 = reach * reach;
      let t = (wx * vx + wy * vy) / l2;
      if (t < 0) t = 0;
      else if (t > 1) t = 1;
      const qx = x0 + vx * t;
      const qy = y0 + vy * t;
      const dx = q.x - qx;
      const dy = q.y - qy;
      if (dx * dx + dy * dy > (q.radius + 8) * (q.radius + 8)) continue;
      const along = t * reach;
      if (along < best) best = along;
      q.sparkT -= dt;
      const spark = q.sparkT <= 0;
      if (spark) q.sparkT = 0.07;
      this.hurt(q, 86 * dt, p.id, q.x, q.y, "laser", spark);
    }
    p.laserLen = best;
  }

  _launchMissile(p) {
    const m = this.missiles.alloc();
    if (!m) return;
    const c = Math.cos(p.heading);
    const s = Math.sin(p.heading);
    m.x = m.px = p.x + c * 24;
    m.y = m.py = p.y + s * 24;
    m.heading = m.pHeading = p.heading;
    m.speed = 510;
    m.life = 1.7;
    m.dmg = 28;
    m.owner = p.id;
    m.target = this._nearestEnemy(p, 900);
    this.emit(EV_MISSILE, m.x, m.y, p.id, 0, 0);
  }

  _nearestEnemy(p, maxDist) {
    let best = 0;
    let bestD = maxDist * maxDist;
    const ps = this.planes;
    for (let i = 0; i < ps.length; i++) {
      const o = ps[i];
      if (!o.alive || o.id === p.id || o.invuln > 0.3) continue;
      if (o.hidden) continue;
      const dx = o.x - p.x;
      const dy = o.y - p.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD) {
        bestD = d2;
        best = o.id;
      }
    }
    return best;
  }

  _dropMine(p) {
    const m = this.mines.alloc();
    if (!m) return;
    m.x = p.x - Math.cos(p.heading) * 26;
    m.y = p.y - Math.sin(p.heading) * 26;
    m.life = 8.5;
    m.arm = 0.55;
    m.owner = p.id;
  }

  _trail(p) {
    p.trailAcc += 1;
    if (p.trailAcc < 2) return;
    p.trailAcc = 0;
    const i = p.trailI;
    const c = Math.cos(p.heading);
    const s = Math.sin(p.heading);
    p.trail[i * 2] = p.x - c * 18;
    p.trail[i * 2 + 1] = p.y - s * 18;
    p.trailI = (i + 1) % TRAIL;
    if (p.trailN < TRAIL) p.trailN += 1;
  }

  _magnet(b, dt) {
    let bestX = 0;
    let bestY = 0;
    let bestD = 280 * 280;
    let found = false;
    const ps = this.planes;
    const ang = Math.atan2(b.vy, b.vx);
    for (let i = 0; i < ps.length; i++) {
      const o = ps[i];
      if (!o.alive || o.id === b.owner || o.invuln > 0) continue;
      const dx = o.x - b.x;
      const dy = o.y - b.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > bestD || d2 < 16) continue;
      const err = angDiff(Math.atan2(dy, dx), ang);
      const a = err < 0 ? -err : err;
      if (a > 0.42) continue;
      bestD = d2;
      bestX = dx;
      bestY = dy;
      found = true;
    }
    if (!found) return;
    const turn = angDiff(Math.atan2(bestY, bestX), ang);
    const step = turn > 2.4 * dt ? 2.4 * dt : turn < -2.4 * dt ? -2.4 * dt : turn;
    const sp = Math.hypot(b.vx, b.vy);
    const next = ang + step;
    b.vx = Math.cos(next) * sp;
    b.vy = Math.sin(next) * sp;
  }

  _bullets(dt) {
    const bag = this.bullets;
    const far = (ARENA_R + 360) * (ARENA_R + 360);
    for (let i = 0; i < bag.n; i++) {
      const b = bag.arr[i];
      b.px = b.x;
      b.py = b.y;
      if (b.owner === this.player.id && b.kind !== GUN.FLAK) this._magnet(b, dt);
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.life <= 0 || b.x * b.x + b.y * b.y > far) {
        if (b.kind === GUN.FLAK) this.emit(EV_POP, b.x, b.y, 0, 0, 0);
        bag.freeAt(i);
        i--;
        continue;
      }
      let hit = false;
      const ps = this.planes;
      for (let j = 0; j < ps.length; j++) {
        const p = ps[j];
        if (!p.alive || p.id === b.owner || p.invuln > 0) continue;
        const dx = p.x - b.x;
        const dy = p.y - b.y;
        const grace = b.owner === this.player.id && b.kind !== GUN.FLAK ? 16 : 0;
        const rr = p.radius + b.r + grace;
        if (dx * dx + dy * dy < rr * rr) {
          this.hurt(p, b.dmg, b.owner, b.x, b.y, "gun", true);
          hit = true;
          break;
        }
      }
      if (hit) {
        bag.freeAt(i);
        i--;
      }
    }
  }

  _missiles(dt) {
    const bag = this.missiles;
    for (let i = 0; i < bag.n; i++) {
      const m = bag.arr[i];
      m.life -= dt;
      if (m.life <= 0) {
        this.emit(EV_BOOM, m.x, m.y, 26, m.owner, 0);
        bag.freeAt(i);
        i--;
        continue;
      }
      let target = this.planeById(m.target);
      if (!target || !target.alive || target.hidden) m.target = 0;
      if (!m.target) {
        const owner = this.planeById(m.owner);
        if (owner) m.target = this._nearestEnemy(owner, 1000);
        target = this.planeById(m.target);
      }
      m.pHeading = m.heading;
      if (target && target.alive) {
        const desired = Math.atan2(target.y - m.y, target.x - m.x);
        const turn = 1.45 * dt;
        m.heading += clamp(angDiff(desired, m.heading), -turn, turn);
      }
      m.px = m.x;
      m.py = m.y;
      m.x += Math.cos(m.heading) * m.speed * dt;
      m.y += Math.sin(m.heading) * m.speed * dt;

      let boom = false;
      const ps = this.planes;
      for (let j = 0; j < ps.length; j++) {
        const p = ps[j];
        if (!p.alive || p.id === m.owner || p.invuln > 0) continue;
        const dx = p.x - m.x;
        const dy = p.y - m.y;
        if (dx * dx + dy * dy < 20 * 20) {
          this._splash(m.x, m.y, m.owner, 30, 18, 62, p.id);
          this.emit(EV_BOOM, m.x, m.y, 48, m.owner, 1);
          boom = true;
          break;
        }
      }
      if (boom) {
        bag.freeAt(i);
        i--;
      }
    }
  }

  _mines(dt) {
    const bag = this.mines;
    for (let i = 0; i < bag.n; i++) {
      const m = bag.arr[i];
      m.life -= dt;
      if (m.arm > 0) m.arm -= dt;
      if (m.life <= 0) {
        bag.freeAt(i);
        i--;
        continue;
      }
      if (m.arm > 0) continue;
      let boom = false;
      const ps = this.planes;
      for (let j = 0; j < ps.length; j++) {
        const p = ps[j];
        if (!p.alive || p.invuln > 0) continue;
        if (p.id === m.owner && m.life > 7.6) continue;
        const dx = p.x - m.x;
        const dy = p.y - m.y;
        if (dx * dx + dy * dy < 28 * 28) {
          this._splash(m.x, m.y, m.owner, 46, 22, 78, 0);
          this.emit(EV_BOOM, m.x, m.y, 70, m.owner, 2);
          boom = true;
          break;
        }
      }
      if (boom) {
        bag.freeAt(i);
        i--;
      }
    }
  }

  _splash(x, y, owner, direct, splashDmg, radius, directId) {
    const r2 = radius * radius;
    const ps = this.planes;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      if (!p.alive || p.invuln > 0) continue;
      const dx = p.x - x;
      const dy = p.y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 > r2) continue;
      const dmg = directId && p.id === directId ? direct : splashDmg * (1 - Math.sqrt(d2) / radius);
      if (dmg > 1) this.hurt(p, dmg, owner, p.x, p.y, "blast", true);
    }
  }

  _rams(dt) {
    const ps = this.planes;
    for (let i = 0; i < ps.length; i++) {
      const a = ps[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < ps.length; j++) {
        const b = ps[j];
        if (!b.alive) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d2 = dx * dx + dy * dy;
        const rr = a.radius + b.radius;
        if (d2 > rr * rr || d2 < 0.0001) continue;
        const d = Math.sqrt(d2);
        const nx = dx / d;
        const ny = dy / d;
        const overlap = (rr - d) * 0.5;
        a.x -= nx * overlap;
        a.y -= ny * overlap;
        b.x += nx * overlap;
        b.y += ny * overlap;
        a.heading = Math.atan2(Math.sin(a.heading) - ny * 0.45, Math.cos(a.heading) - nx * 0.45);
        b.heading = Math.atan2(Math.sin(b.heading) + ny * 0.45, Math.cos(b.heading) + nx * 0.45);
        if (a.ramCd <= 0 && b.ramCd <= 0 && a.invuln <= 0 && b.invuln <= 0) {
          a.ramCd = 0.55;
          b.ramCd = 0.55;
          this.hurt(a, 16, b.id, a.x, a.y, "ram", true);
          this.hurt(b, 16, a.id, b.x, b.y, "ram", true);
        }
      }
    }
  }

  _pickups(dt) {
    const crates = this.crates;
    const you = this.player;
    for (let j = 0; j < crates.length; j++) {
      const c = crates[j];
      if (!c.active) {
        c.tug = 0;
        c.latch = 0;
        c.tugT = 0;
        continue;
      }
      if (c.latch && (!you || !you.alive)) {
        c.latch = 0;
        c.tugT = 0;
      }
      if (c.tugT > 0) c.tugT -= dt;
      c.tug = 0;
    }
    const ps = this.planes;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      if (!p.alive) continue;
      if (p.startGun && p.invuln > 3.6) continue;
      for (let j = 0; j < crates.length; j++) {
        const c = crates[j];
        if (!c.active) continue;
        if (c.latch && !p.isPlayer) continue;
        const dx = c.x - p.x;
        const dy = c.y - p.y;
        const reach = p.isPlayer ? (this.magnetR || 40) : 40;
        const d2 = dx * dx + dy * dy;
        const latched = p.isPlayer && c.latch === p.id;
        if (!latched && d2 > reach * reach) continue;
        if (p.isPlayer) {
          if (!latched) {
            c.latch = p.id;
            c.tugT = 0.62;
          }
          const d = Math.sqrt(d2) || 1;
          const remain = c.tugT > 0.016 ? c.tugT : 0.016;
          const step = Math.max(0, d - 18) * Math.min(1, dt / remain);
          if (step > 0) {
            c.x -= (dx / d) * step;
            c.y -= (dy / d) * step;
          }
          c.tug = 1;
          if (c.tugT > 0) continue;
        }
        this._applyCrate(p, c.type);
        c.active = false;
        c.tug = 0;
        c.latch = 0;
        c.tugT = 0;
        this.emit(EV_PICKUP, p.x, p.y, p.id, c.type, 0);
      }
    }
  }

  _applyCrate(p, type) {
    if (type === CRATE.SHIELD) {
      p.shieldT = 8.5;
      p.shieldHp = 80;
      return;
    }
    if (type === CRATE.OVERDRIVE) {
      p.overT = 6.5;
      return;
    }
    p.startGun = false;
    p.gunMod = type;
    p.weaponT = GUN_TIME[type] || 8;
    if (type === CRATE.MISSILE) p.missileCd = 0.12;
    if (type === CRATE.MINE) p.mineCd = 0.15;
  }
}
