/**
 * Headless sortie. Confirms the sim stays finite, shots land, a crate
 * actually changes a plane, and the sky has no edge: you can fly for
 * ever, the origin shifts under you, and the fight keeps up. No DOM.
 */
import { upgradeFace, upgradeStats } from "../js/catalog.js";
import { GameSim } from "../js/sim.js";
import { stepScreen } from "../js/screens.js";
import { CHUNK, CRATE, REBASE_AT, RECYCLE_R } from "../js/content.js";

const sim = new GameSim(42);
const input = { usePointer: false, aimX: 0, aimY: 0, turn: 0, burn: false, brake: false };
let shots = 0;
let kills = 0;

function finite(p) {
  if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.heading)) {
    throw new Error("non-finite plane " + p.name);
  }
}

for (let i = 0; i < 60 * 25; i++) {
  input.turn = Math.sin(i / 40) ;
  input.burn = i % 180 < 40;
  sim.step(1 / 60, null);
  for (const p of sim.planes) if (p.joined) finite(p);
  shots += sim.bullets.n;
  for (const p of sim.planes) kills += p.kills;
}

if (shots < 1000) throw new Error("bots barely fired: " + shots);
const titleKills = sim.planes.reduce((s, p) => s + p.kills, 0);
if (titleKills < 1) throw new Error("no title-screen kills");

sim.startSortie("Redtail");
const player = sim.player;
if (!player.alive || player.name !== "Redtail") throw new Error("sortie did not seat the player");

let playerShots = 0;
for (let i = 0; i < 90; i++) {
  input.turn = 0.4;
  input.burn = i % 50 < 15;
  sim.step(1 / 60, input);
  finite(player);
  if (player.flash > 0) playerShots++;
}
if (playerShots < 5) throw new Error("player gun did not cycle");

player.invuln = 0;
const before = player.hp;
sim.hurt(player, 30, sim.planes[1].id, player.x, player.y, "gun", true);
if (player.hp !== before - 30) throw new Error("hurt did not apply");
sim.hurt(player, 500, sim.planes[1].id, player.x, player.y, "gun", true);
if (player.alive) throw new Error("player should be dead");
if (sim.planes[1].kills < 1) throw new Error("killer was not credited");
if (sim.planes[1].score < 100) throw new Error("kill did not add score");
if (!player.lastKiller) throw new Error("missing killer name");

const respawnAt = sim.time + 2;
while (player.respawn > 0 && sim.time < respawnAt) sim.step(1 / 60, null);
if (player.alive) throw new Error("player respawned without Fly again");
sim.forceRespawn(player);
if (!player.alive) throw new Error("player did not respawn");
const foe = sim.planes[2];
foe.alive = true;
foe.invuln = 0;
foe.hp = 8;
const scored = player.score;
sim.hurt(foe, 30, player.id, foe.x, foe.y, "gun", true);
if (foe.alive) throw new Error("bot should be dead");
if (player.score < scored + 100) throw new Error("player score did not rise on a kill");
if (sim.player.score < 0) throw new Error("score went negative");
if (player.invuln <= 0) throw new Error("respawn without grace");

sim._applyCrate(player, CRATE.LASER);
if (player.gunMod !== CRATE.LASER || player.weaponT <= 0) throw new Error("laser crate failed");
sim._applyCrate(player, CRATE.SHIELD);
if (player.shieldHp < 40) throw new Error("shield crate failed");

const pool = sim.bullets.n;
for (let i = 0; i < 600; i++) sim.step(1 / 60, input);
if (sim.bullets.n > 320) throw new Error("bullet pool overflow");
for (const p of sim.planes) if (p.joined) finite(p);

const edge = sim.player;
edge.invuln = 999;
edge.x = edge.px = 4000;
edge.y = edge.py = 0;
edge.heading = edge.pHeading = 0;
edge.angVel = 0;
const absX = () => edge.x + sim.chunkX * CHUNK;
const startAbs = absX();
for (let i = 0; i < 40; i++) {
  sim.step(1 / 60, { pointer: "keys", turn: 0, burn: false, brake: false, aimX: 0, aimY: 0 });
  finite(edge);
}
if (Math.abs(edge.heading) > 0.02) throw new Error("something turned the plane past the old rim " + edge.heading);
if (edge.outside || edge.edge) throw new Error("edge flags set in an endless sky");
if (absX() - startAbs < 250) throw new Error("plane did not keep flying " + (absX() - startAbs));
if (Math.abs(edge.x) > REBASE_AT) throw new Error("origin did not shift " + edge.x);
edge.invuln = 0;

function holdOthers(sim, p) {
  for (const o of sim.planes) {
    if (o === p) continue;
    o.alive = false;
    o.respawn = 999;
  }
}

const rim = new GameSim(7);
rim.startSortie("Rim");
const flyer = rim.player;
holdOthers(rim, flyer);
// Where the old rim used to be: nothing should happen here now.
flyer.x = flyer.px = 1260;
flyer.y = flyer.py = 20;
flyer.heading = 0.15;
flyer.angVel = 0;
const speedBefore = flyer.speed;
let slow = speedBefore;
for (let i = 0; i < 120; i++) {
  rim.step(1 / 60, {
    pointer: "mouse",
    usePointer: true,
    mouseActive: true,
    aimX: flyer.x + 600,
    aimY: flyer.y + 90,
    turn: 0,
    burn: false,
    brake: false,
  });
  if (flyer.speed < slow) slow = flyer.speed;
}
if (flyer.outside || flyer.rimCue) throw new Error("rim cue in an endless sky");
if (slow < speedBefore - 1) throw new Error("open sky stole speed " + slow + " from " + speedBefore);

flyer.x = flyer.px = 0;
flyer.y = flyer.py = 0;
flyer.heading = 0;
flyer.angVel = 0;
flyer.fuel = 1;
flyer.burnRamp = 0;
let early = 0;
let topped = 0;
for (let i = 0; i < 30; i++) {
  rim.step(1 / 60, {
    pointer: "none",
    usePointer: false,
    mouseActive: false,
    aimX: 0,
    aimY: 0,
    turn: 0,
    burn: true,
    brake: false,
  });
  if (i === 8) early = flyer.speed;
  if (flyer.speed > topped) topped = flyer.speed;
}
if (early > speedBefore * 1.22) throw new Error("burn ramped too fast " + early);
if (topped > speedBefore * 1.31) throw new Error("burn tops at " + topped);
if (topped < speedBefore * 1.25) throw new Error("burn never reached 1.3x " + topped);

flyer.x = flyer.px = 900;
flyer.y = flyer.py = 0;
flyer.heading = 0;
flyer.angVel = 0;
flyer.fuel = 1;
flyer.burnRamp = 0;
let flung = 0;
const hBurn = flyer.heading;
for (let i = 0; i < 90; i++) {
  rim.step(1 / 60, {
    pointer: "keys",
    usePointer: false,
    mouseActive: false,
    aimX: 0,
    aimY: 0,
    turn: i < 30 ? 1 : 0,
    burn: i < 30,
    brake: false,
  });
  const r = Math.hypot(flyer.x, flyer.y);
  if (r > flung) flung = r;
}
let turned = flyer.heading - hBurn;
if (turned > Math.PI) turned -= Math.PI * 2;
if (turned < -Math.PI) turned += Math.PI * 2;
if (Math.abs(turned) < 1) throw new Error("burn stole the turn " + turned);
if (flyer.burnCut) throw new Error("burn was cut with no rim");

flyer.x = flyer.px = 0;
flyer.y = flyer.py = 0;
flyer.heading = 0;
flyer.angVel = 0;
flyer.bank = 0;
let half = -1;
for (let i = 0; i < 100; i++) {
  rim.step(1 / 60, {
    pointer: "mouse",
    usePointer: true,
    mouseActive: false,
    aimX: flyer.x - 480,
    aimY: flyer.y,
    turn: 0,
    burn: false,
    brake: false,
  });
  let d = flyer.heading;
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  // Either way round is fine for a dead-astern target; it just has to come round fast.
  if (Math.abs(d) > Math.PI - 0.3) {
    half = (i + 1) / 60;
    break;
  }
}
if (half < 0 || half > 1.25) throw new Error("mouse half turn took " + half);

flyer.x = flyer.px = -200;
flyer.y = flyer.py = 0;
flyer.heading = 0;
flyer.angVel = 3.2;
flyer.bank = 1;
flyer.burnCut = 0;
flyer.burnRamp = 0;
for (let i = 0; i < 12; i++) {
  rim.step(1 / 60, {
    pointer: "none",
    usePointer: false,
    mouseActive: false,
    aimX: flyer.x + 30,
    aimY: flyer.y,
    turn: 0,
    burn: false,
    brake: false,
  });
}
if (Math.abs(flyer.angVel) > 0.02) throw new Error("idle did not settle " + flyer.angVel);
flyer.x = flyer.px = -650;
flyer.y = flyer.py = 0;
flyer.heading = 0;
flyer.angVel = 0;
flyer.burnCut = 0;
flyer.burnRamp = 0;
flyer.outside = false;
const settled = flyer.heading;
for (let i = 0; i < 180; i++) {
  rim.step(1 / 60, {
    pointer: "none",
    usePointer: false,
    mouseActive: false,
    aimX: flyer.x + Math.cos(flyer.heading) * 40,
    aimY: flyer.y + Math.sin(flyer.heading) * 8,
    turn: 0,
    burn: false,
    brake: false,
  });
}
let drift = flyer.heading - settled;
if (drift > Math.PI) drift -= Math.PI * 2;
if (drift < -Math.PI) drift += Math.PI * 2;
if (Math.abs(drift) > 0.002 || Math.abs(flyer.angVel) > 0.002) throw new Error("idle drift " + drift);

const born = new GameSim(11);
born.startSortie("In");
const you = born.player;
function closest(g, p) {
  let best = Infinity;
  for (const o of g.planes) {
    if (o === p || !o.alive) continue;
    best = Math.min(best, Math.hypot(o.x - p.x, o.y - p.y));
  }
  return best;
}
if (closest(born, you) < 300) throw new Error("player spawned on top of a bot " + closest(born, you));
if (closest(born, you) > 1400) throw new Error("player spawned far from the fight " + closest(born, you));
if (you.invuln < 4) throw new Error("spawn grace is " + you.invuln);
born.step(1 / 60, null);
if (born.diff > 0.22) throw new Error("opening difficulty " + born.diff);

const fight = new GameSim(21);
fight.startSortie("Ace");
const shooter = fight.player;
const mark = fight.planes[1];
holdOthers(fight, shooter);
mark.alive = true;
mark.joined = true;
mark.respawn = 999;
mark.hp = 40;
mark.invuln = 0;
shooter.x = shooter.px = 0;
shooter.y = shooter.py = 0;
shooter.heading = 0;
shooter.angVel = 0;
shooter.invuln = 0;
shooter.hp = 110;
shooter.fireCd = 0;
for (let i = 0; i < 240 && mark.alive; i++) {
  mark.x = mark.px = 420;
  mark.y = mark.py = 36;
  mark.invuln = 0;
  mark.ramCd = 5;
  shooter.ramCd = 5;
  fight.step(1 / 60, {
    pointer: "mouse",
    usePointer: true,
    mouseActive: true,
    aimX: mark.x,
    aimY: mark.y,
    turn: 0,
    burn: false,
    brake: false,
  });
}
if (mark.alive || shooter.kills < 1) throw new Error("aim-at-bot produced no kill");

let respawnCards = 0;
for (let n = 0; n < 50; n++) {
  const g = new GameSim(300 + n);
  g.startSortie("Again");
  const pilot = g.player;
  pilot.alive = false;
  pilot.hp = 0;
  pilot.respawn = 0;
  pilot.flyAt = 0;
  const deaths = pilot.deaths;
  respawnCards += 1;
  g.forceRespawn(pilot);
  const gap = closest(g, pilot);
  if (gap < 300) throw new Error("respawn " + n + " on top of a bot at " + gap);
  if (pilot.invuln < 3.5) throw new Error("respawn " + n + " has no grace");
  if (!pilot.alive) throw new Error("respawn " + n + " did not revive");
  let phase = "play";
  for (let i = 0; i < 30; i++) {
    g.step(1 / 60, {
      pointer: "mouse",
      usePointer: true,
      mouseActive: true,
      aimX: pilot.x + 700,
      aimY: pilot.y,
      turn: 0,
      burn: true,
      brake: false,
    });
    if (!pilot.alive && phase === "play") {
      phase = "dead";
      respawnCards += 1;
    }
  }
  if (pilot.deaths !== deaths) throw new Error("respawn " + n + " died again");
}
if (respawnCards !== 50) throw new Error("death cards " + respawnCards);

const boosted = new GameSim(77);
boosted.applyLoadout(
  { color: "#c2452d", accent: "#f6edd9", trim: "#241c16", mark: 0, trail: "rgba(42,33,24,0.4)" },
  { hp: 110, fireMul: 1, fuelDrain: 1.15, fuelFill: 2.05, brakeMul: 1, turnMul: 1 },
  { ups: { engine: 3, agility: 3, armor: 3, guns: 3, magnet: 3 }, trail: "chalk", perk: "spread" }
);
boosted.startSortie("Boost");
const ace = boosted.player;
boosted.step(1 / 60, {
  pointer: "none",
  usePointer: false,
  mouseActive: false,
  aimX: 0,
  aimY: 0,
  turn: 0,
  burn: false,
  brake: false,
});
if (ace.speed < 460 * 1.4) throw new Error("engine upgrade " + ace.speed);
if (ace.maxHp < 110 * 1.7) throw new Error("armor upgrade " + ace.maxHp);
if (ace.gunMod !== 1 || ace.weaponT < 9 || !ace.startGun) throw new Error("start weapon missing");
const perkGuns = { spread: 1, missile: 2, laser: 3, flak: 4, mine: 5 };
for (const id in perkGuns) {
  const probe = new GameSim(id.length * 17);
  probe.applyLoadout(
    { color: "#c2452d", accent: "#f6edd9", trim: "#241c16", mark: 0, trail: "rgba(42,33,24,0.4)" },
    { hp: 110, fireMul: 1, fuelDrain: 1.15, fuelFill: 2.05, brakeMul: 1, turnMul: 1 },
    { ups: { engine: 0, agility: 0, armor: 0, guns: 0, magnet: 0 }, trail: "cloth", perk: id }
  );
  probe.startSortie("Perk");
  if (probe.player.gunMod !== perkGuns[id] || !probe.player.startGun) {
    throw new Error("perk " + id + " spawned " + probe.player.gunMod);
  }
}
if (ace.trailStyle !== "chalk") throw new Error("contrail style");
if (boosted.magnetR < 290 || boosted.magnetR > 310) throw new Error("magnet " + boosted.magnetR);
if (boosted.dmgBonus < 1.4 || boosted.fireBonus > 0.8) throw new Error("guns upgrade");
for (let i = 0; i < 24; i++) {
  boosted.step(1 / 60, {
    pointer: "keys",
    usePointer: false,
    mouseActive: false,
    aimX: 0,
    aimY: 0,
    turn: 1,
    burn: false,
    brake: false,
  });
}
if (ace.angVel < 3.5) throw new Error("agility upgrade " + ace.angVel);
if (ace.bank < 1.15) throw new Error("agility bank " + ace.bank);
if (ace.engineTier !== 3) throw new Error("engine tier " + ace.engineTier);

const step = upgradeStats({ engine: 1, agility: 1, armor: 1, guns: 1, magnet: 1 });
if (Math.abs(step.speedMul - 1.15) > 0.001 || Math.abs(step.turnMul - 1.2) > 0.001) {
  throw new Error("upgrade step size");
}
if (Math.abs(step.hpMul - 1.25) > 0.001 || Math.abs(step.dmgMul - 1.15) > 0.001) {
  throw new Error("armor or gun step");
}
if (Math.abs(step.fireMul - 1 / 1.1) > 0.001 || step.magnet !== 150) {
  throw new Error("gun rate or magnet step");
}
const top = upgradeStats({ engine: 3, agility: 3, armor: 3, guns: 3, magnet: 3 });
if (Math.abs(top.speedMul - 1.45) > 0.001 || Math.abs(top.turnMul - 1.6) > 0.001) throw new Error("max step");
if (Math.abs(top.hpMul - 1.75) > 0.001 || top.magnet !== 300) throw new Error("max hull or magnet");
const bare = upgradeStats({ engine: 0, agility: 0, armor: 0, guns: 0, magnet: 0 });
if (bare.magnet !== 90) throw new Error("base magnet " + bare.magnet);
const speedFace = upgradeFace("engine", 0);
if (speedFace.text !== "Speed 460 → 529") throw new Error(speedFace.text);

const fast = new GameSim(9);
fast.applyLoadout(
  { color: "#c2452d", accent: "#f6edd9", trim: "#241c16", mark: 0, trail: "rgba(42,33,24,0.4)" },
  { hp: 110, fireMul: 1, fuelDrain: 1.15, fuelFill: 2.05, brakeMul: 1, turnMul: 1 },
  { ups: { engine: 3, agility: 3, armor: 3, guns: 3, magnet: 3 }, trail: "cloth", perk: "none" }
);
fast.startSortie("Fast");
const jet = fast.player;
// Two minutes due east on full burn, far past where the old arena wall stood.
jet.invuln = 999;
jet.heading = jet.pHeading = 0;
jet.angVel = 0;
let travelled = 0;
let jx = jet.x + fast.chunkX * CHUNK;
let jy = jet.y + fast.chunkY * CHUNK;
let maxLocal = 0;
let crateSeen = 0;
let nearBots = Infinity;
for (let i = 0; i < 60 * 120; i++) {
  fast.step(1 / 60, {
    pointer: "keys",
    usePointer: false,
    mouseActive: false,
    aimX: 0,
    aimY: 0,
    turn: 0,
    burn: i % 120 < 50,
    brake: false,
  });
  jet.invuln = 999;
  finite(jet);
  // Path length, since the burn chase-assist bends toward bots ahead.
  const nx = jet.x + fast.chunkX * CHUNK;
  const ny = jet.y + fast.chunkY * CHUNK;
  travelled += Math.hypot(nx - jx, ny - jy);
  jx = nx;
  jy = ny;
  maxLocal = Math.max(maxLocal, Math.abs(jet.x), Math.abs(jet.y));
  if (i > 600 && i % 60 === 0) {
    let n = 0;
    for (const o of fast.planes) {
      if (o.isPlayer || !o.joined) continue;
      finite(o);
      if (o.alive && Math.hypot(o.x - jet.x, o.y - jet.y) < RECYCLE_R) n++;
    }
    nearBots = Math.min(nearBots, n);
    for (const c of fast.crates) if (c.active && Math.hypot(c.x - jet.x, c.y - jet.y) < 1400) crateSeen++;
  }
}
if (travelled < 60000) throw new Error("long flight only covered " + travelled);
if (maxLocal > REBASE_AT + 40) throw new Error("local coordinates grew to " + maxLocal);
if (nearBots < 4) throw new Error("the sky emptied out far from Home: " + nearBots + " bots near");
if (crateSeen < 20) throw new Error("crates did not follow the flight " + crateSeen);
for (const b of fast.bullets.arr.slice(0, fast.bullets.n)) {
  if (Math.abs(b.x - jet.x) > RECYCLE_R + 1500) throw new Error("stale bullet far behind");
}

// Then fight out there: bots should engage the player, not drift away.
jet.invuln = 0;
jet.hp = jet.maxHp = 100000;
const hitsBefore = fast.seq;
let shotAt = 0;
let closeBots = 0;
for (let i = 0; i < 60 * 30; i++) {
  fast.step(1 / 60, {
    pointer: "keys",
    usePointer: false,
    mouseActive: false,
    aimX: 0,
    aimY: 0,
    turn: Math.sin(i / 50),
    burn: false,
    brake: false,
  });
  for (let k = 0; k < fast.bullets.n; k++) if (fast.bullets.arr[k].owner !== jet.id) shotAt++;
  if (i % 60 === 0) {
    for (const o of fast.planes) if (!o.isPlayer && o.alive && Math.hypot(o.x - jet.x, o.y - jet.y) < 900) closeBots++;
  }
}
if (shotAt < 200) throw new Error("bots did not engage far from Home " + shotAt);
if (closeBots < 30) throw new Error("bots stayed away far from Home " + closeBots);
if (fast.seq === hitsBefore) throw new Error("no events far from Home");

// A billion units out, the numbers the sim uses still stay small.
const far = new GameSim(5);
far.startSortie("Far");
far.chunkX = 1e6;
far.chunkY = -1e6;
for (let i = 0; i < 60 * 20; i++) {
  far.step(1 / 60, { pointer: "keys", turn: 0.2, burn: i % 90 < 30, brake: false, aimX: 0, aimY: 0 });
  for (const o of far.planes) if (o.joined) finite(o);
}
if (Math.abs(far.player.x) > REBASE_AT + 40) throw new Error("far flight grew local x");

const mag = new GameSim(3);
mag.applyLoadout(
  { color: "#c2452d", accent: "#f6edd9", trim: "#241c16", mark: 0, trail: "rgba(42,33,24,0.4)" },
  { hp: 110, fireMul: 1, fuelDrain: 1.15, fuelFill: 2.05, brakeMul: 1, turnMul: 1 },
  { ups: { engine: 0, agility: 0, armor: 0, guns: 0, magnet: 3 }, trail: "cloth", perk: "none" }
);
mag.startSortie("Mag");
holdOthers(mag, mag.player);
const box = mag.crates[0];
box.active = true;
box.x = mag.player.x + 70;
box.y = mag.player.y;
box.type = 1;
box.life = 12;
box.max = 12;
mag.step(1 / 60, {
  pointer: "keys",
  usePointer: false,
  mouseActive: false,
  aimX: 0,
  aimY: 0,
  turn: 0,
  burn: false,
  brake: false,
});
if (!box.active || !box.tug) throw new Error("pull line did not start");
let held = 0;
for (let i = 0; i < 50 && box.active; i++) {
  mag.step(1 / 60, {
    pointer: "keys",
    usePointer: false,
    mouseActive: false,
    aimX: 0,
    aimY: 0,
    turn: 0,
    burn: false,
    brake: false,
  });
  if (box.tug) held++;
}
if (box.active) throw new Error("latched crate was not collected");
if (held < 30) throw new Error("pull line died early " + held);

// Straight-burn density: hold Burn with the tank kept full and fly straight.
// Bots should wait ahead, off screen, and never land on top of anyone.
function density(fuelFull) {
  let near = 0, samples = 0;
  for (let seed = 0; seed < 12; seed++) {
    const g = new GameSim(100 + seed);
    g.startSortie("Run");
    const pilot = g.player;
    for (let i = 0; i < 60 * 90; i++) {
      if (!pilot.alive && pilot.respawn <= 0) g.forceRespawn(pilot);
      if (fuelFull && pilot.alive) pilot.fuel = 1;
      g.step(1 / 60, { pointer: "keys", turn: 0, burn: true, brake: false, aimX: 0, aimY: 0 });
      if (i < 600 || i % 30) continue;
      samples++;
      for (const o of g.planes) {
        if (!o.isPlayer && o.joined && o.alive && Math.hypot(o.x - pilot.x, o.y - pilot.y) < 1000) near++;
      }
    }
  }
  return near / samples;
}
const burnDensity = density(true);
const heldDensity = density(false);
if (burnDensity < 2.5) throw new Error("straight full burn leaves the sky empty: " + burnDensity.toFixed(2) + " bots within 1000");

function screen(phase, shopFrom, action, held) {
  const next = stepScreen(phase, shopFrom, action, held);
  if (!next) throw new Error("dead button " + phase + " " + action);
  return next;
}
let view = screen("play", "title", "end");
if (view.phase !== "debrief") throw new Error("end sortie");
view = screen(view.phase, view.shopFrom, "hangar");
if (view.phase !== "shop" || view.shopFrom !== "debrief") throw new Error("hangar from debrief");
view = screen(view.phase, view.shopFrom, "back");
if (view.phase !== "debrief") throw new Error("back landed on " + view.phase);
view = screen(view.phase, view.shopFrom, "fly");
if (view.phase !== "play" || view.launch !== "sortie") throw new Error("fly again");
if (stepScreen("shop", "debrief", "fly")) throw new Error("fly again worked inside the shop");
if (stepScreen("debrief", "debrief", "takeoff")) throw new Error("takeoff stole the debrief");

view = screen("title", "title", "hangar");
view = screen(view.phase, view.shopFrom, "back");
if (view.phase !== "title") throw new Error("title hangar back");
view = screen(view.phase, view.shopFrom, "takeoff");
if (view.launch !== "sortie") throw new Error("takeoff");

view = screen("dead", "title", "hangar");
view = screen(view.phase, view.shopFrom, "back");
if (view.phase !== "dead") throw new Error("death hangar back");
view = screen(view.phase, view.shopFrom, "respawn");
if (view.launch !== "respawn" || view.phase !== "play") throw new Error("fly again from the death card");

console.log("smoke ok", {
  burnDensity: Number(burnDensity.toFixed(2)),
  heldDensity: Number(heldDensity.toFixed(2)),
  titleKills,
  playerDeaths: player.deaths,
  bulletsSeen: pool,
  diff: Number(sim.diff.toFixed(2)),
});
