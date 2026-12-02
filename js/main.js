/**
 * Boot, phases, and the frame loop.
 * Simulation advances only through LocalSession.
 */

import { AudioBus } from "./audio.js";
import { kitById, perkById, skinById, trailById } from "./catalog.js";
import { Shop } from "./hangar.js";
import { Input } from "./input.js";
import { Renderer } from "./render.js";
import { LocalSession } from "./session.js";
import { EV_BOOM, EV_HIT, EV_KILL, EV_MISSILE, EV_PICKUP, GameSim } from "./sim.js";
import { loadHangar, saveHangar } from "./store.js";
import { Hud } from "./ui.js";

const STEP = 1 / 60;
const KEY_NAME = "dogfight-den-pilot";
const KEY_BEST = "dogfight-den-best";
const KEY_MUTE = "dogfight-den-mute";

function cleanName(s) {
  const t = String(s || "").replace(/[^A-Za-z0-9 '\-]/g, "").trim().slice(0, 14);
  return t || "Redtail";
}

function storeGet(key) {
  try {
    return localStorage.getItem(key);
  } catch (err) {
    return null;
  }
}

function storeSet(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch (err) {
    /* private mode and locked storage can refuse; the sortie still runs */
  }
}

function loadBest() {
  const n = Number(storeGet(KEY_BEST));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

const app = {
  phase: "title",
  held: null,
  best: 0,
  aSeq: 0,
  wasFlash: false,
  hintUntil: 0,
  acc: 0,
  last: 0,
  hidden: false,
  fpsAcc: 0,
  fpsN: 0,
  debug: false,
};

function $(id) {
  return document.getElementById(id);
}

function setPhase(next) {
  app.phase = next;
  document.body.dataset.phase = next;
  $("title").hidden = next !== "title";
  $("dead").hidden = next !== "dead";
  $("pause").hidden = next !== "pause";
  $("debrief").hidden = next !== "debrief";
  $("shop").hidden = next !== "shop";
  $("hud").hidden = next === "title" || next === "debrief" || next === "shop";
  $("pauseBtn").hidden = next !== "play" && next !== "dead";
  if (next !== "play" || app.hintDone) $("hint").hidden = true;
}

function snapshot() {
  const p = app.sim.player;
  return {
    score: p.score,
    kills: p.kills,
    deaths: p.deaths,
    bestStreak: p.bestStreak,
    time: app.sim.combatTime,
  };
}

function rememberBest(score) {
  if (score > app.best) {
    app.best = score;
    storeSet(KEY_BEST, String(app.best));
    app.hud.setBest(app.best);
  }
}

function takeOff() {
  if (app.phase !== "title" || app.takingOff) return;
  app.takingOff = true;
  app.audio.resume();
  const name = cleanName($("pilot").value);
  $("pilot").value = name;
  storeSet(KEY_NAME, name);
  app.sim.startSortie(name);
  app.wasFlash = false;
  app.aSeq = app.sim.seq;
  app.renderer.lastSeq = app.sim.seq;
  setPhase("play");
  app.takingOff = false;
  showLoadout();
  app.audio.takeoff();
  if (!app.hinted) {
    app.hinted = true;
    const pads = document.body.classList.contains("pads");
    $("hint").hidden = false;
    $("hint").textContent = pads
      ? "Drag to steer. Burn kicks you on. Brake tightens the turn."
      : "Cursor steers. Hold click or space to burn. S brakes.";
    app.hintUntil = performance.now() + 7000;
  }
}

function showLoadout() {
  const el = $("loadoutTag");
  if (!el) return;
  const u = app.hangar.ups || {};
  const roman = ["", "I", "II", "III"];
  const bits = [];
  if (u.engine) bits.push("Engine " + roman[u.engine]);
  if (u.agility) bits.push("Agility " + roman[u.agility]);
  if (u.armor) bits.push("Armor " + roman[u.armor]);
  if (u.guns) bits.push("Guns " + roman[u.guns]);
  if (u.magnet) bits.push("Magnet " + roman[u.magnet]);
  const perk = perkById(app.hangar.perk);
  if (perk && perk.id !== "none") bits.push(perk.name + " 10s");
  const trail = trailById(app.hangar.trail);
  if (trail && trail.id !== "cloth") bits.push(trail.name);
  if (!bits.length) {
    el.hidden = true;
    app.loadoutUntil = 0;
    return;
  }
  el.textContent = bits.join(", ");
  el.hidden = false;
  app.loadoutUntil = performance.now() + (app.sim.reducedMotion ? 1800 : 3400);
}

function dismissHint() {
  app.hintDone = true;
  app.hintUntil = 0;
  $("hint").hidden = true;
}

function respawnNow() {
  const p = app.sim.player;
  if (app.suppressFly) return;
  if (!p.alive && p.respawn > p.flyAt) return;
  if (!p.alive) app.sim.forceRespawn(p);
  if (!p.alive) return;
  app.input.clearHeld();
  app.suppressFly = false;
  app.renderer.camX = p.x;
  app.renderer.camY = p.y;
  app.respawnAt = app.sim.time;
  showLoadout();
  if (app.phase === "dead" || app.phase === "pause") setPhase("play");
}

function pause() {
  if (app.phase !== "play" && app.phase !== "dead") return;
  app.held = app.phase;
  setPhase("pause");
  app.audio.engineAt(0, false, false);
}

function resume() {
  if (app.phase !== "pause") return;
  const back = app.held === "dead" && !app.sim.player.alive ? "dead" : "play";
  app.held = null;
  setPhase(back);
}

function endSortie() {
  const stats = snapshot();
  rememberBest(stats.score);
  app.hud.showDebrief(stats);
  app.sim.hangar();
  app.held = null;
  setPhase("debrief");
  app.audio.engineAt(0, false, false);
}

function flyAgain() {
  takeOff();
}

function hangar() {
  if (app.phase !== "debrief") app.sim.hangar();
  setPhase("title");
}

function paintPurse() {
  const n = app.hangar.coins | 0;
  $("purseHud").textContent = String(n);
  $("purseTitle").textContent = n + (n === 1 ? " coin" : " coins");
  $("purseDead").textContent = "Purse " + n;
}

function applyHangar(sim, state) {
  sim.applyLoadout(skinById(state.skin), kitById(state.kit), {
    ups: state.ups,
    trail: state.trail,
    perk: state.perk,
  });
}

function coinsForKill(streak) {
  const s = streak < 1 ? 1 : streak > 6 ? 6 : streak;
  let n = 20;
  if (s >= 2) n += (s > 5 ? 5 : s) * 2;
  if (s >= 3) n += 6;
  if (s >= 5) n += 8;
  return n;
}

function grantCoins(n) {
  if (n <= 0) return;
  app.hangar.coins += n;
  if (app.hangar.coins > 999999) app.hangar.coins = 999999;
  commitHangar();
}

/**
 * Writes the hangar, leaving a ?qa=coins grant out of the saved purse.
 * Earnings are kept. A spend uses the grant first.
 */
function commitHangar() {
  if (app.qa) {
    app.shop.sync(app.hangar);
    paintPurse();
    return;
  }
  const session = app.savedCoins + app.bonus;
  const delta = app.hangar.coins - session;
  if (delta >= 0) {
    app.savedCoins += delta;
  } else {
    let spend = -delta;
    const use = spend < app.bonus ? spend : app.bonus;
    app.bonus -= use;
    spend -= use;
    app.savedCoins -= spend;
  }
  if (app.savedCoins < 0) app.savedCoins = 0;
  if (app.savedCoins > 999999) app.savedCoins = 999999;
  const clean = saveHangar({
    v: app.hangar.v,
    coins: app.savedCoins,
    skins: app.hangar.skins,
    kits: app.hangar.kits,
    skin: app.hangar.skin,
    kit: app.hangar.kit,
    ups: app.hangar.ups,
    trails: app.hangar.trails,
    trail: app.hangar.trail,
    perks: app.hangar.perks,
    perk: app.hangar.perk,
  });
  app.savedCoins = clean.coins;
  app.hangar.v = clean.v;
  app.hangar.skins = clean.skins;
  app.hangar.kits = clean.kits;
  app.hangar.skin = clean.skin;
  app.hangar.kit = clean.kit;
  app.hangar.ups = clean.ups;
  app.hangar.trails = clean.trails;
  app.hangar.trail = clean.trail;
  app.hangar.perks = clean.perks;
  app.hangar.perk = clean.perk;
  app.hangar.coins = app.savedCoins + app.bonus;
  app.shop.sync(app.hangar);
  paintPurse();
}

function pollPurse(steps) {
  const sim = app.sim;
  const player = sim.player;
  const ev = sim.ev;
  let gain = 0;
  for (let i = 0; i < ev.length; i++) {
    const e = ev[i];
    if (e.seq <= app.pSeq || e.seq > sim.seq) continue;
    if (e.type === EV_KILL && e.b === player.id) {
      gain += coinsForKill(player.streak);
    } else if (e.type === EV_PICKUP && e.a === player.id) {
      gain += 8;
    }
  }
  app.pSeq = sim.seq;
  if (app.phase === "play" && player.alive && player.joined) {
    app.air += steps * STEP;
    while (app.air >= 12) {
      app.air -= 12;
      gain += 1;
    }
  } else if (!player.alive) {
    app.air = 0;
  }
  grantCoins(gain);
}

function openShop() {
  if (app.phase !== "title" && app.phase !== "dead" && app.phase !== "debrief") return;
  app.shopFrom = app.phase;
  app.shop.open();
  setPhase("shop");
  app.audio.engineAt(0, false, false);
}

function closeShop() {
  if (app.phase !== "shop") return;
  app.shop.close();
  setPhase(app.shopFrom || "title");
}

function toggleMute() {
  app.audio.resume();
  const muted = !app.audio.muted;
  app.audio.setMuted(muted);
  storeSet(KEY_MUTE, muted ? "1" : "0");
  $("muteBtn").textContent = muted ? "Muted" : "Sound";
  $("muteBtn").setAttribute("aria-pressed", muted ? "true" : "false");
}

function nearCam(x, y) {
  const dx = x - app.renderer.camX;
  const dy = y - app.renderer.camY;
  return dx * dx + dy * dy < 780 * 780;
}

function pollAudio() {
  const sim = app.sim;
  const ev = sim.ev;
  const player = sim.player;
  for (let i = 0; i < ev.length; i++) {
    const e = ev[i];
    if (e.seq <= app.aSeq || e.seq > sim.seq) continue;
    if (e.type === EV_KILL && player && e.a === player.id) app.audio.death();
    else if (e.type === EV_KILL && nearCam(e.x, e.y)) app.audio.boom(true);
    else if (e.type === EV_BOOM && nearCam(e.x, e.y)) app.audio.boom(e.a > 50);
    else if (e.type === EV_PICKUP && player && e.a === player.id) app.audio.pickup();
    else if (e.type === EV_HIT && player && e.b === player.id) app.audio.tag();
    else if (e.type === EV_HIT && player && e.a === player.id && e.c > 4) app.audio.hit();
    else if (e.type === EV_MISSILE && player && e.a === player.id) app.audio.missile();
  }
  app.aSeq = sim.seq;
  const flashing = player.alive && player.flash > 0.04;
  if (flashing && !app.wasFlash) app.audio.gun(false);
  app.wasFlash = flashing;
}

function frame(now) {
  requestAnimationFrame(frame);
  if (app.hidden) return;
  if (!app.last) app.last = now;
  let dt = (now - app.last) / 1000;
  app.last = now;
  if (dt < 0) dt = 0;
  if (dt > 0.05) dt = 0.05;

  const sim = app.sim;
  const player = sim.player;
  let input = null;
  app.renderer.advanceBurn(dt, app.phase === "play" && player.alive && player.burning);
  if (app.phase === "play" && player.alive) {
    const r = app.renderer;
    const z = r.viewZoom();
    input = app.input.sample(
      r.camX - r.shakeX / z,
      r.camY - r.shakeY / z,
      z,
      r.w,
      r.h
    );
  }

  if (app.phase !== "pause") {
    app.acc += dt;
    let steps = 0;
    while (app.acc >= STEP && steps < 5) {
      app.session.step(STEP, input);
      app.acc -= STEP;
      steps++;
    }
    pollPurse(steps);
  }

  if (player.joined && sim.started) {
    if (!player.alive && app.phase === "play") {
      const fresh = app.respawnAt != null && app.sim.time - app.respawnAt < 0.45 && player.invuln > 0;
      if (!fresh) {
        setPhase("dead");
        app.suppressFly = !!(app.input.mouseBurn || app.input.keyBurn || app.input.btnBurn);
      }
    } else if (player.alive && app.phase === "dead") {
      setPhase("play");
      app.suppressFly = false;
    }
  }

  const alpha = app.phase === "pause" ? 1 : app.acc / STEP;
  app.renderer.showReticle = app.phase === "play" && app.input.kind === "mouse" && app.input.mouseInside;
  app.renderer.retX = app.input.sx;
  app.renderer.retY = app.input.sy;
  app.renderer.drain();
  app.renderer.draw(alpha, dt);
  pollAudio();

  if (player.joined && sim.started && app.phase !== "title") {
    app.audio.engineAt(player.speed, player.burning, player.alive && app.phase !== "pause");
    rememberBest(player.score);
  } else {
    app.audio.engineAt(0, false, false);
  }

  app.hud.sync(sim, dt, app.phase);

  if (!app.hintDone && player.kills > 0) dismissHint();
  if (app.phase === "play" && app.hintUntil && now > app.hintUntil) dismissHint();
  if (app.loadoutUntil && now > app.loadoutUntil) {
    app.loadoutUntil = 0;
    const tag = $("loadoutTag");
    if (tag) tag.hidden = true;
  }

  const vig = $("vignette");
  const hurt = player.alive && player.hp < 36 && app.phase === "play";
  if (vig.classList.contains("hurt") !== hurt) vig.classList.toggle("hurt", hurt);

  if (app.debug) {
    app.fpsAcc += dt;
    app.fpsN += 1;
    if (app.fpsAcc >= 0.5) {
      app.hud.setFps(String(Math.round(app.fpsN / app.fpsAcc)));
      app.fpsAcc = 0;
      app.fpsN = 0;
    }
  }
}

function boot() {
  const canvas = $("c");
  const sim = new GameSim();
  app.sim = sim;
  app.hangar = loadHangar();
  app.savedCoins = app.hangar.coins;
  app.qa = /(?:\?|&)qa=coins(?:&|$)/.test(location.search);
  app.bonus = app.qa ? 1000 : 0;
  const qaOn = !app.qa;
  const qaNote = $("qaNote");
  const qaTitle = $("qaNoteTitle");
  if (qaNote) qaNote.hidden = qaOn;
  if (qaTitle) qaTitle.hidden = qaOn;
  app.hangar.coins = app.savedCoins + app.bonus;
  applyHangar(sim, app.hangar);
  app.session = new LocalSession(sim);
  app.renderer = new Renderer(canvas, sim);
  app.input = new Input(canvas, $("burn"), $("brake"));
  app.audio = new AudioBus();
  app.hud = new Hud(document);
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  app.shop = new Shop({
    state: app.hangar,
    reduced: motion.matches,
    onChange() {
      commitHangar();
      applyHangar(app.sim, app.hangar);
    },
  });
  app.air = 0;
  app.pSeq = sim.seq;
  paintPurse();
  app.best = loadBest();
  app.hud.setBest(app.best);
  app.debug = /(?:\?|&)debug\b/.test(location.search);
  if (app.debug) $("fps").hidden = false;

  const saved = storeGet(KEY_NAME);
  if (saved) $("pilot").value = cleanName(saved);
  if (storeGet(KEY_MUTE) === "1") {
    app.audio.setMuted(true);
    $("muteBtn").textContent = "Muted";
    $("muteBtn").setAttribute("aria-pressed", "true");
  }

  const applyMotion = () => {
    sim.reducedMotion = motion.matches;
    if (app.shop) app.shop.setReduced(motion.matches);
  };
  applyMotion();
  motion.addEventListener("change", applyMotion);

  const pads = window.matchMedia("(pointer: coarse), (max-width: 900px)");
  const applyPads = () => document.body.classList.toggle("pads", pads.matches);
  applyPads();
  pads.addEventListener("change", applyPads);

  $("openShop").addEventListener("click", openShop);
  $("openShopDead").addEventListener("click", openShop);
  $("shopBack").addEventListener("click", closeShop);
  $("go").addEventListener("click", takeOff);
  $("titleForm").addEventListener("submit", (e) => {
    e.preventDefault();
    takeOff();
  });
  $("again").addEventListener("click", respawnNow);
  $("endFromDead").addEventListener("click", endSortie);
  $("resume").addEventListener("click", resume);
  $("endFromPause").addEventListener("click", endSortie);
  $("fly").addEventListener("click", flyAgain);
  $("toHangar").addEventListener("click", openShop);
  $("pauseBtn").addEventListener("click", () => {
    app.audio.resume();
    if (app.phase === "pause") resume();
    else pause();
  });
  $("muteBtn").addEventListener("click", toggleMute);

  window.addEventListener("keydown", (e) => {
    if (e.target && e.target.matches && e.target.matches("input, textarea")) {
      return;
    }
    app.audio.resume();
    if (e.code === "Escape") {
      if (app.phase === "shop") closeShop();
      else if (app.phase === "play" || app.phase === "dead") pause();
      else if (app.phase === "pause") resume();
      else if (app.phase === "debrief") hangar();
    } else if (e.code === "KeyM") {
      toggleMute();
    } else     if (e.code === "Enter" && app.phase === "title") {
      e.preventDefault();
      takeOff();
    } else if ((e.code === "Enter" || e.code === "Space") && app.phase === "dead") {
      if (e.repeat) return;
      e.preventDefault();
      respawnNow();
    } else if (e.code === "KeyP") {
      if (app.phase === "pause") resume();
      else pause();
    }
  });

  document.addEventListener("visibilitychange", () => {
    app.hidden = document.hidden;
    app.last = 0;
  });

  window.addEventListener("resize", () => app.renderer.resize());
  window.addEventListener("pointerdown", () => app.audio.resume(), { once: false });
  window.addEventListener("pointerup", () => {
    app.suppressFly = false;
  });
  window.addEventListener("keyup", (e) => {
    if (e.code === "Space" || e.code === "Enter") app.suppressFly = false;
  });

  setPhase("title");
  app.last = 0;
  requestAnimationFrame(frame);
}

boot();
