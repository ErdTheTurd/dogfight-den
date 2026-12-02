/**
 * Headless sortie. Confirms the sim stays finite, shots land, and a
 * crate actually changes a plane. No DOM.
 */
import { GameSim } from "../js/sim.js";
import { CRATE } from "../js/content.js";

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

console.log("smoke ok", {
  titleKills,
  playerDeaths: player.deaths,
  bulletsSeen: pool,
  diff: Number(sim.diff.toFixed(2)),
});
