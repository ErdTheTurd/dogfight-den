/**
 * DOM chrome. Reads the sim; the only writes are menu actions passed in.
 * Text is pushed only when the string actually changes.
 */

import { GUN_COLOR, GUN_NAME, GUN_TIME, PLANE_HP } from "./content.js";

function byRank(a, b) {
  if (a.score !== b.score) return b.score - a.score;
  if (a.kills !== b.kills) return b.kills - a.kills;
  if (a.isPlayer !== b.isPlayer) return a.isPlayer ? -1 : 1;
  return a.id - b.id;
}

function byFeedTime(a, b) {
  return b.t - a.t;
}

function fmt(n) {
  const v = n < 0 ? 0 : n | 0;
  if (v < 1000) return String(v);
  const head = (v / 1000) | 0;
  const tail = v % 1000;
  const s = String(tail);
  return head + "," + (tail < 10 ? "00" + s : tail < 100 ? "0" + s : s);
}

function fmtTime(s) {
  const m = (s / 60) | 0;
  const r = s % 60 | 0;
  return m + ":" + (r < 10 ? "0" : "") + r;
}

export class Hud {
  constructor(root) {
    this.root = root;
    this.feed = root.querySelectorAll("#feed p");
    this.rows = root.querySelectorAll("#board li");
    this.score = root.querySelector("#score");
    this.streak = root.querySelector("#streak");
    this.hpFill = root.querySelector("#hpFill");
    this.weapon = root.querySelector("#weapon");
    this.weaponRow = root.querySelector("#weaponRow");
    this.weaponFill = root.querySelector("#weaponFill");
    this.burnFill = root.querySelector("#burnFill");
    this.cover = root.querySelector("#cover");
    this.edge = root.querySelector("#edgeWarn");
    this.hint = root.querySelector("#hint");
    this.killerName = root.querySelector("#killerName");
    this.killerSwatch = root.querySelector("#killerSwatch");
    this.lifeLine = root.querySelector("#lifeLine");
    this.matchLine = root.querySelector("#matchLine");
    this.count = root.querySelector("#countdown");
    this.again = root.querySelector("#again");
    this.bestTitle = root.querySelector("#bestTitle");
    this.bestDebrief = root.querySelector("#bestDebrief");
    this.dScore = root.querySelector("#dScore");
    this.dKills = root.querySelector("#dKills");
    this.dDeaths = root.querySelector("#dDeaths");
    this.dStreak = root.querySelector("#dStreak");
    this.dTime = root.querySelector("#dTime");
    this.fps = root.querySelector("#fps");
    this.cache = Object.create(null);
    this.hpPct = -1;
    this.burnPct = -1;
    this.weapPct = -1;
    this.tenths = -1;
    this.boardAcc = 0;
  }

  text(el, value) {
    if (this.cache[el.id] === value) return;
    this.cache[el.id] = value;
    el.textContent = value;
  }

  sync(sim, dt, phase) {
    const p = sim.player;
    const playing = phase === "play" || phase === "dead";
    if (!playing || !p.joined) return;

    this.text(this.score, fmt(p.score));
    if (p.score !== this.lastScore) {
      this.lastScore = p.score;
      this.paintBoard(sim);
      this.boardAcc = 0;
    }
    this.text(this.streak, p.streak >= 2 ? "Streak " + p.streak : "");

    const maxHp = p.maxHp || PLANE_HP;
    const hp = p.hp / maxHp;
    const hpPct = (hp < 0 ? 0 : hp > 1 ? 1 : hp) * 100;
    if (hpPct !== this.hpPct) {
      this.hpPct = hpPct;
      this.hpFill.style.width = hpPct + "%";
    }

    let label = "";
    let frac = 0;
    let color = "#241c16";
    if (p.gunMod && p.weaponT > 0) {
      if (p.startGun) {
        const tenths = (p.weaponT * 10) | 0;
        const whole = (tenths / 10) | 0;
        label = "Opening " + (GUN_NAME[p.gunMod] || "gun") + " " + whole + "." + (tenths % 10);
        frac = p.weaponT / 10;
        color = "#241c16";
      } else {
        label = GUN_NAME[p.gunMod] || "Guns";
        frac = p.weaponT / (GUN_TIME[p.gunMod] || 1);
        color = GUN_COLOR[p.gunMod] || "#241c16";
      }
      if (p.shieldT > 0) label += " + shield";
      if (p.overT > 0) label += " + drive";
    } else if (p.shieldT > 0) {
      label = "Shield";
      frac = p.shieldT / 8.5;
      color = "#2c5878";
    } else if (p.overT > 0) {
      label = "Overdrive";
      frac = p.overT / 6.5;
      color = "#c2452d";
    }
    const showWeapon = label.length > 0;
    const hideWeapon = !showWeapon;
    if (this.weaponRow.hidden !== hideWeapon) this.weaponRow.hidden = hideWeapon;
    if (showWeapon) {
      this.text(this.weapon, label);
      if (this.weapColor !== color) {
        this.weapColor = color;
        this.weaponFill.style.background = color;
      }
      const wp = (frac < 0 ? 0 : frac > 1 ? 1 : frac) * 100;
      if (wp !== this.weapPct) {
        this.weapPct = wp;
        this.weaponFill.style.width = wp + "%";
      }
    }

    const bp = p.fuel * 100;
    if (bp !== this.burnPct) {
      this.burnPct = bp;
      this.burnFill.style.width = bp + "%";
    }
    this.text(this.cover, p.hidden ? "In cover" : "");
    const showEdge = p.alive && p.outside;
    if (this.edge.hidden === showEdge) this.edge.hidden = !showEdge;

    this.boardAcc += dt;
    if (this.boardAcc >= 0.2) {
      this.boardAcc = 0;
      this.paintBoard(sim);
      this.paintFeed(sim);
    }

    if (phase === "dead") this.paintDeath(sim);
  }

  paintDeath(sim) {
    const p = sim.player;
    this.text(this.killerName, p.lastKiller || "the sky");
    const kc = p.lastKillerColor || "#241c16";
    if (this.killerColor !== kc) {
      this.killerColor = kc;
      this.killerSwatch.style.background = kc;
    }
    const lk = p.lastLifeKills | 0;
    const life = lk + (lk === 1 ? " kill this life" : " kills this life") + " · streak " + (p.lastStreak | 0);
    this.text(this.lifeLine, life);
    this.text(this.matchLine, "Score " + fmt(p.score));
    const remain = Math.max(0, p.respawn - p.flyAt);
    const locked = remain > 0.02;
    if (this.again && this.again.disabled !== locked) this.again.disabled = locked;
    const tenths = (remain * 10) | 0;
    if (tenths !== this.tenths || this.edgeLocked !== locked) {
      this.tenths = tenths;
      this.edgeLocked = locked;
      if (!locked) {
        this.count.textContent = "";
      } else {
        const whole = (tenths / 10) | 0;
        const frac = tenths % 10;
        this.count.textContent = "Fly again in " + whole + "." + frac;
      }
    }
  }

  paintBoard(sim) {
    const ps = sim.planes;
    const list = this._rank;
    if (!list) this._rank = [];
    const rank = this._rank;
    rank.length = 0;
    for (let i = 0; i < ps.length; i++) if (ps[i].joined) rank.push(ps[i]);
    rank.sort(byRank);
    const rows = this.rows;
    const narrow = typeof window !== "undefined" && window.matchMedia("(max-width: 720px)").matches;
    const limit = narrow ? 3 : 5;
    const top = rank.length < limit ? rank.length : limit;
    let playerAt = -1;
    for (let i = 0; i < rank.length; i++) if (rank[i].isPlayer) playerAt = i;
    for (let i = 0; i < 5; i++) {
      const row = rows[i];
      if (i >= top) {
        row.hidden = true;
        continue;
      }
      row.hidden = false;
      this.fillRow(row, i + 1, rank[i]);
    }
    const extra = rows[5];
    if (playerAt >= limit) {
      extra.hidden = false;
      this.fillRow(extra, playerAt + 1, rank[playerAt]);
    } else {
      extra.hidden = true;
    }
  }

  fillRow(row, place, plane) {
    row.classList.toggle("me", !!plane.isPlayer);
    const rk = row.children[0];
    const sw = row.children[1];
    const nm = row.children[2];
    const sc = row.children[3];
    const placeText = String(place);
    if (rk.textContent !== placeText) rk.textContent = placeText;
    if (sw._c !== plane.color) {
      sw._c = plane.color;
      sw.style.background = plane.color;
    }
    if (nm.textContent !== plane.name) nm.textContent = plane.name;
    const score = fmt(plane.score);
    if (sc.textContent !== score) sc.textContent = score;
  }

  paintFeed(sim) {
    const items = this._feed;
    if (!items) this._feed = [];
    const list = this._feed;
    list.length = 0;
    const feed = sim.feed;
    for (let i = 0; i < feed.length; i++) {
      const f = feed[i];
      if (f.t > 0 && sim.time - f.t < 5.6) list.push(f);
    }
    list.sort(byFeedTime);
    for (let i = 0; i < this.feed.length; i++) {
      const el = this.feed[i];
      const f = list[i];
      if (!f) {
        el.hidden = true;
        continue;
      }
      el.hidden = false;
      const a = el.children[0];
      const b = el.children[1];
      if (a.textContent !== f.killer) a.textContent = f.killer;
      if (b.textContent !== f.victim) b.textContent = f.victim;
      if (a.style.color !== f.kcol) a.style.color = f.kcol;
      if (b.style.color !== f.vcol) b.style.color = f.vcol;
    }
  }

  setBest(n) {
    const s = n > 0 ? "Best " + fmt(n) : "No sorties yet";
    this.bestTitle.textContent = s;
    this.bestDebrief.textContent = s;
  }

  showDebrief(stats) {
    this.dScore.textContent = fmt(stats.score);
    this.dKills.textContent = String(stats.kills | 0);
    this.dDeaths.textContent = String(stats.deaths | 0);
    this.dStreak.textContent = String(stats.bestStreak | 0);
    this.dTime.textContent = fmtTime(stats.time);
  }

  setFps(text) {
    if (this.fps.textContent !== text) this.fps.textContent = text;
  }
}
