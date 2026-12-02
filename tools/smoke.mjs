/**
 * Headless sortie. Confirms the sim stays finite, shots land, and a
 * crate actually changes a plane. No DOM.
 */
import { upgradeFace, upgradeStats } from "../js/catalog.js";
import { GameSim } from "../js/sim.js";
import { stepScreen } from "../js/screens.js";
import { CRATE, WARN_R } from "../js/content.js";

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
edge.x = 4000;
edge.y = 0;
edge.invuln = 0;
const hp = edge.hp;
for (let i = 0; i < 40; i++) sim.step(1 / 60, input);
if (Math.hypot(edge.x, edge.y) > 2100 && edge.alive && edge.hp >= hp) {
  throw new Error("edge did not push or hurt");
}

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
flyer.x = flyer.px = WARN_R + 160;
flyer.y = flyer.py = 20;
flyer.heading = 0.15;
flyer.angVel = 0;
flyer.outside = true;
flyer.rimCue = 1;
const speedBefore = flyer.speed;
let slow = speedBefore;
let backIn = -1;
for (let i = 0; i < 120; i++) {
  rim.step(1 / 60, {
    pointer: "mouse",
    usePointer: true,
    mouseActive: true,
    aimX: 0,
    aimY: 0,
    turn: 0,
    burn: false,
    brake: false,
  });
  if (flyer.speed < slow) slow = flyer.speed;
  if (Math.hypot(flyer.x, flyer.y) <= WARN_R && !flyer.outside && flyer.rimCue === 0) {
    backIn = (i + 1) / 60;
    break;
  }
}
if (backIn < 0 || backIn > 2) throw new Error("rim return took " + backIn);
if (slow < speedBefore - 1) throw new Error("rim stole speed " + slow + " from " + speedBefore);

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

flyer.x = flyer.px = WARN_R - 200;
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
if (flung > WARN_R + 50) throw new Error("a short burn left the rim " + flung);
if (flyer.outside) throw new Error("still outside after the burn");

flyer.x = flyer.px = WARN_R + 120;
flyer.y = flyer.py = 0;
flyer.heading = 0.05;
flyer.angVel = 0;
flyer.outside = true;
let wobbled = -1;
for (let i = 0; i < 180; i++) {
  const wob = Math.sin(i / 3) * 14;
  rim.step(1 / 60, {
    pointer: "mouse",
    usePointer: true,
    mouseActive: true,
    aimX: flyer.x - 280,
    aimY: flyer.y + wob,
    turn: 0,
    burn: false,
    brake: false,
  });
  if (Math.hypot(flyer.x, flyer.y) <= WARN_R && !flyer.outside) {
    wobbled = (i + 1) / 60;
    break;
  }
}
if (wobbled < 0 || wobbled > 3) throw new Error("inward aim stayed outside " + wobbled);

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
  if (d < -Math.PI + 0.3) {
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
const spawnR = Math.hypot(you.x, you.y);
if (spawnR > WARN_R * 0.7) throw new Error("player spawned near the rim " + spawnR);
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
  const placed = Math.hypot(pilot.x, pilot.y);
  if (placed > WARN_R * 0.7) throw new Error("respawn " + n + " outside at " + placed);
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
  if (Math.hypot(pilot.x, pilot.y) > WARN_R + 20) throw new Error("respawn " + n + " burned out");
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
holdOthers(fast, jet);
jet.x = jet.px = WARN_R - 120;
jet.y = jet.py = 0;
jet.heading = 0;
jet.angVel = 0;
jet.fuel = 1;
jet.burnRamp = 1;
jet.burnCut = 0;
let peak = 0;
for (let i = 0; i < 120; i++) {
  fast.step(1 / 60, {
    pointer: "keys",
    usePointer: false,
    mouseActive: false,
    aimX: 0,
    aimY: 0,
    turn: 0,
    burn: true,
    brake: false,
  });
  const r = Math.hypot(jet.x, jet.y);
  if (r > peak) peak = r;
}
if (peak > WARN_R) throw new Error("max engine left the rim " + peak);
if (jet.outside) throw new Error("max engine still outside");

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
  titleKills,
  playerDeaths: player.deaths,
  bulletsSeen: pool,
  diff: Number(sim.diff.toFixed(2)),
});
