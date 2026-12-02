/**
 * The hangar screen. Preview, buy, and equip. Persistence lives in store.js.
 */

import {
  KIT_FILL,
  KIT_ICON,
  KITS,
  PERKS,
  PLANE_ICON,
  SKINS,
  TRAILS,
  UPGRADES,
  kitById,
  perkById,
  skinById,
  trailById,
  upById,
  upgradeFace,
} from "./catalog.js";
import { paintInkPlane } from "./ink.js";

const SVG = "http://www.w3.org/2000/svg";

function el(id) {
  return document.getElementById(id);
}

function icon(path, fill, stitch) {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 48 28");
  svg.setAttribute("class", "chip");
  svg.setAttribute("aria-hidden", "true");
  const p = document.createElementNS(SVG, "path");
  p.setAttribute("d", path);
  p.setAttribute("fill", fill || "none");
  p.setAttribute("stroke", "#2a2118");
  p.setAttribute("stroke-width", "1.6");
  p.setAttribute("stroke-linejoin", "round");
  p.setAttribute("stroke-linecap", "round");
  svg.appendChild(p);
  if (stitch) {
    const s = document.createElementNS(SVG, "path");
    s.setAttribute("d", stitch);
    s.setAttribute("fill", "none");
    s.setAttribute("stroke", "#2a2118");
    s.setAttribute("stroke-width", "1.2");
    s.setAttribute("stroke-linecap", "round");
    svg.appendChild(s);
  }
  return svg;
}

export class Shop {
  constructor(opts) {
    this.state = opts.state;
    this.onChange = opts.onChange;
    this.reduced = !!opts.reduced;
    this.kind = "skin";
    this.sel = this.state.skin;
    this.tab = "skin";
    this.raf = 0;
    this.plane = {
      id: 7,
      bank: 0.22,
      burning: false,
      overT: 0,
      flash: 0,
      hitFlash: 0,
      isPlayer: true,
      color: "#c2452d",
      accent: "#f6edd9",
      trim: "#241c16",
      mark: 0,
    };
    this.canvas = el("shopPreview");
    this.ctx = this.canvas.getContext("2d");
    this.rows = Object.create(null);
    this.build(el("skinList"), SKINS, "skin");
    this.build(el("kitList"), KITS, "kit");
    this.build(el("trailList"), TRAILS, "trail");
    this.build(el("perkList"), PERKS, "perk");
    this.buildUps();
    const tabs = el("shopTabs");
    if (tabs) {
      const buttons = tabs.querySelectorAll("button");
      for (let i = 0; i < buttons.length; i++) {
        buttons[i].addEventListener("click", () => this.showTab(buttons[i].dataset.tab));
      }
      tabs.addEventListener("keydown", (e) => {
        const list = tabs.querySelectorAll('[role="tab"]');
        let index = -1;
        for (let i = 0; i < list.length; i++) if (list[i] === document.activeElement) index = i;
        if (index < 0) return;
        let next = -1;
        if (e.key === "ArrowRight" || e.key === "ArrowDown") next = (index + 1) % list.length;
        else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = (index - 1 + list.length) % list.length;
        else if (e.key === "Home") next = 0;
        else if (e.key === "End") next = list.length - 1;
        if (next < 0 || next === index) return;
        e.preventDefault();
        list[next].focus();
        this.showTab(list[next].dataset.tab);
      });
    }
    el("shopAct").addEventListener("click", () => this.act());
    this.showTab("skin");
  }

  showTab(tab) {
    this.tab = tab || "skin";
    this.kind = this.tab;
    const buttons = el("shopTabs") ? el("shopTabs").querySelectorAll("button") : [];
    let selected = null;
    for (let i = 0; i < buttons.length; i++) {
      const on = buttons[i].dataset.tab === this.tab;
      buttons[i].classList.toggle("on", on);
      buttons[i].setAttribute("aria-selected", on ? "true" : "false");
      buttons[i].tabIndex = on ? 0 : -1;
      if (on) selected = buttons[i];
    }
    const tabs = el("shopTabs");
    if (selected && tabs && tabs.contains(document.activeElement)) selected.focus();
    const panes = {
      skin: el("skinList"),
      kit: el("kitPane"),
      up: el("upList"),
      trail: el("trailList"),
      perk: el("perkList"),
    };
    const keys = ["skin", "kit", "up", "trail", "perk"];
    for (let i = 0; i < keys.length; i++) {
      const node = panes[keys[i]];
      if (node) node.hidden = keys[i] !== this.tab;
    }
    if (this.tab === "skin") this.sel = this.state.skin;
    else if (this.tab === "kit") this.sel = this.state.kit;
    else if (this.tab === "trail") this.sel = this.state.trail || "cloth";
    else if (this.tab === "perk") this.sel = this.state.perk || "none";
    else if (this.tab === "up") this.sel = this.sel && upById(this.sel) ? this.sel : "engine";
    this.refresh();
  }

  build(root, list, kind) {
    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "item";
      btn.dataset.kind = kind;
      btn.dataset.id = item.id;
      const chip = kind === "skin"
        ? icon(PLANE_ICON, item.color)
        : icon(
          KIT_ICON[item.id] || KIT_ICON.stock,
          KIT_FILL[item.id] || "#f4efe4",
          item.id === "quilt" ? "M18 8 V21 M28 8 V21 M9 14.5 H39" : ""
        );
      const name = document.createElement("span");
      name.className = "item-name";
      name.textContent = item.name;
      const price = document.createElement("span");
      price.className = "item-price";
      btn.appendChild(chip);
      btn.appendChild(name);
      btn.appendChild(price);
      btn.addEventListener("click", () => {
        this.kind = kind;
        this.sel = item.id;
        this.refresh();
      });
      root.appendChild(btn);
      this.rows[kind + ":" + item.id] = { btn, price };
    }
  }

  buildUps() {
    const root = el("upList");
    if (!root) return;
    for (let i = 0; i < UPGRADES.length; i++) {
      const item = UPGRADES[i];
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "item";
      btn.dataset.kind = "up";
      btn.dataset.id = item.id;
      const chip = icon(PLANE_ICON, "#c2452d");
      btn.classList.add("upgrade");
      const name = document.createElement("span");
      name.className = "item-name";
      const title = document.createElement("span");
      title.textContent = item.name;
      const stat = document.createElement("span");
      stat.className = "up-read";
      const bar = document.createElement("span");
      bar.className = "up-bar";
      const ahead = document.createElement("i");
      ahead.className = "up-next";
      const fill = document.createElement("i");
      fill.className = "up-now";
      bar.appendChild(ahead);
      bar.appendChild(fill);
      name.appendChild(title);
      name.appendChild(stat);
      name.appendChild(bar);
      const price = document.createElement("span");
      price.className = "item-price";
      btn.appendChild(chip);
      btn.appendChild(name);
      btn.appendChild(price);
      btn.addEventListener("click", () => {
        this.kind = "up";
        this.sel = item.id;
        this.refresh();
      });
      root.appendChild(btn);
      this.rows["up:" + item.id] = { btn, price, name, stat, ahead, fill };
    }
  }

  setReduced(reduced) {
    this.reduced = !!reduced;
  }

  sync() {
    this.refresh();
  }

  open() {
    this.showTab(this.tab || "skin");
    this.stop();
    const loop = (now) => {
      this.draw(now);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  close() {
    this.stop();
  }

  stop() {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  selected() {
    if (this.kind === "kit") return kitById(this.sel);
    if (this.kind === "trail") return trailById(this.sel);
    if (this.kind === "perk") return perkById(this.sel);
    if (this.kind === "up") return upById(this.sel);
    return skinById(this.sel);
  }

  listFor(kind) {
    if (kind === "kit") return this.state.kits;
    if (kind === "trail") return this.state.trails || ["cloth"];
    if (kind === "perk") return this.state.perks || ["none"];
    return this.state.skins;
  }

  equippedId(kind) {
    if (kind === "kit") return this.state.kit;
    if (kind === "trail") return this.state.trail || "cloth";
    if (kind === "perk") return this.state.perk || "none";
    return this.state.skin;
  }

  refresh() {
    const state = this.state;
    const coin = el("coinCount");
    if (coin) coin.textContent = String(state.coins);
    for (let i = 0; i < SKINS.length; i++) this.paintRow("skin", SKINS[i], state.skin);
    for (let i = 0; i < KITS.length; i++) this.paintRow("kit", KITS[i], state.kit);
    for (let i = 0; i < TRAILS.length; i++) this.paintRow("trail", TRAILS[i], state.trail || "cloth");
    for (let i = 0; i < PERKS.length; i++) this.paintRow("perk", PERKS[i], state.perk || "none");
    for (let i = 0; i < UPGRADES.length; i++) this.paintUp(UPGRADES[i]);
    const item = this.selected();
    el("shopName").textContent = item.name;
    const act = el("shopAct");
    if (this.kind === "up") {
      const tier = (state.ups && state.ups[item.id]) || 0;
      const next = tier < 3 ? item.prices[tier] : 0;
      el("shopBlurb").textContent = item.blurb + " Step " + tier + " of 3.";
      if (tier >= 3) {
        act.disabled = true;
        act.textContent = "Fully fitted";
      } else if (state.coins < next) {
        act.disabled = true;
        act.textContent = "Need " + (next - state.coins) + " more";
      } else {
        act.disabled = false;
        act.textContent = "Buy step " + (tier + 1) + " for " + next;
      }
    } else {
      el("shopBlurb").textContent = item.blurb;
      const have = this.listFor(this.kind).indexOf(item.id) >= 0;
      const on = this.equippedId(this.kind) === item.id;
      if (!have) {
        const short = state.coins < item.price;
        act.disabled = short;
        act.textContent = short ? "Need " + (item.price - state.coins) + " more" : "Buy for " + item.price;
      } else if (on) {
        act.disabled = true;
        act.textContent = "On the plane";
      } else {
        act.disabled = false;
        act.textContent = "Equip";
      }
    }
    this.applyPreview(item);
  }

  paintRow(kind, item, equippedId) {
    const row = this.rows[kind + ":" + item.id];
    if (!row) return;
    const owned = this.listFor(kind).indexOf(item.id) >= 0;
    row.btn.classList.toggle("on", item.id === equippedId);
    row.btn.classList.toggle("sel", this.kind === kind && this.sel === item.id);
    row.price.textContent = item.id === equippedId ? "On" : owned ? "Yours" : String(item.price);
  }

  paintUp(item) {
    const row = this.rows["up:" + item.id];
    if (!row) return;
    const tier = (this.state.ups && this.state.ups[item.id]) || 0;
    row.btn.classList.toggle("on", tier > 0);
    row.btn.classList.toggle("sel", this.kind === "up" && this.sel === item.id);
    row.price.textContent = tier >= 3 ? "Full" : "Step " + tier;
    if (row.stat) {
      const face = upgradeFace(item.id, tier);
      row.stat.textContent = face.text;
      row.ahead.style.width = (face.next * 100) + "%";
      row.fill.style.width = (face.now * 100) + "%";
    }
  }

  applyPreview(item) {
    const p = this.plane;
    const skin = this.kind === "skin" ? item : skinById(this.state.skin);
    p.color = skin.color;
    p.accent = skin.accent;
    p.trim = skin.trim;
    p.mark = skin.mark;
    p.trailStyle = this.kind === "trail" ? item.id : (this.state.trail || "cloth");
  }

  act() {
    const item = this.selected();
    const state = this.state;
    if (this.kind === "up") {
      if (!state.ups) state.ups = { engine: 0, agility: 0, armor: 0, guns: 0, magnet: 0 };
      const tier = state.ups[item.id] || 0;
      if (tier >= 3) return;
      const price = item.prices[tier];
      if (state.coins < price) return;
      state.coins -= price;
      state.ups[item.id] = tier + 1;
      this.onChange(state);
      this.refresh();
      return;
    }
    const list = this.listFor(this.kind);
    if (list.indexOf(item.id) < 0) {
      if (state.coins < item.price) return;
      state.coins -= item.price;
      list.push(item.id);
    }
    if (this.kind === "kit") state.kit = item.id;
    else if (this.kind === "trail") state.trail = item.id;
    else if (this.kind === "perk") state.perk = item.id;
    else state.skin = item.id;
    this.onChange(state);
    this.refresh();
  }

  draw(now) {
    const canvas = this.canvas;
    const ctx = this.ctx;
    if (!ctx) return;
    const w = canvas.clientWidth || 280;
    const h = canvas.clientHeight || 168;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const pw = Math.max(1, Math.round(w * dpr));
    const ph = Math.max(1, Math.round(h * dpr));
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#d8c4a2";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "rgba(42,33,24,0.18)";
    ctx.lineWidth = 1;
    for (let i = 0; i < 5; i++) {
      const y = 24 + i * 28;
      ctx.beginPath();
      ctx.moveTo(12, y);
      ctx.quadraticCurveTo(w * 0.5, y + (i % 2 ? 4 : -3), w - 12, y + 1);
      ctx.stroke();
    }
    const t = now * 0.001;
    const p = this.plane;
    const kitDemo = this.kind === "kit" ? this.sel : "";
    const trail = this.kind === "trail" ? this.sel : (this.state.trail || "cloth");
    p.burning = !this.reduced && kitDemo === "tank";
    p.overT = 0;
    p.flash = !this.reduced && kitDemo === "quick" && Math.sin(t * 16) > 0.2 ? 0.05 : 0;
    if (this.reduced) p.bank = kitDemo === "rudder" ? 0.45 : 0.18;
    else if (kitDemo === "rudder") p.bank = Math.sin(t * 0.9) * 0.62;
    else p.bank = Math.sin(t * 0.7) * 0.35;
    const owned = this.state.ups || {};
    p.armorTier = owned.armor || 0;
    p.engineTier = owned.engine || 0;
    p.gunsTier = owned.guns || 0;
    p.agilityTier = owned.agility || 0;
    ctx.save();
    ctx.translate(w * 0.5, h * 0.56);
    ctx.strokeStyle = trail === "chalk" ? "rgba(246,239,226,0.95)" : trail === "rust" ? "rgba(122,52,28,0.85)" : "rgba(42,33,24,0.35)";
    ctx.lineWidth = trail === "chalk" ? 5 : 2.2;
    if (trail === "rust") ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(-70, 18);
    ctx.quadraticCurveTo(-20, 8, 10, 0);
    ctx.stroke();
    ctx.setLineDash([]);
    const s = Math.min(w, h) / 70;
    ctx.scale(s, s);
    ctx.rotate(this.reduced ? -0.2 : Math.sin(t * 0.45) * 0.4);
    paintInkPlane(ctx, p, t, this.reduced);
    ctx.restore();
  }
}
