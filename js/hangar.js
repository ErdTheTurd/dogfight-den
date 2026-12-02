/**
 * The hangar screen. Preview, buy, and equip. Persistence lives in store.js.
 */

import { KIT_FILL, KIT_ICON, KITS, PLANE_ICON, SKINS, kitById, skinById } from "./catalog.js";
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
    el("shopAct").addEventListener("click", () => this.act());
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

  setReduced(reduced) {
    this.reduced = !!reduced;
  }

  sync(state) {
    this.state = state;
    this.refresh();
  }

  open() {
    if (this.kind === "skin" && this.state.skins.indexOf(this.sel) < 0) this.sel = this.state.skin;
    if (this.kind === "kit" && this.state.kits.indexOf(this.sel) < 0) this.sel = this.state.kit;
    this.refresh();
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
    return this.kind === "kit" ? kitById(this.sel) : skinById(this.sel);
  }

  owned(item) {
    const list = this.kind === "kit" ? this.state.kits : this.state.skins;
    return list.indexOf(item.id) >= 0;
  }

  equipped(item) {
    return this.kind === "kit" ? this.state.kit === item.id : this.state.skin === item.id;
  }

  refresh() {
    const state = this.state;
    const coin = el("coinCount");
    if (coin) coin.textContent = String(state.coins);
    const skins = SKINS;
    const kits = KITS;
    for (let i = 0; i < skins.length; i++) this.paintRow("skin", skins[i], state.skin);
    for (let i = 0; i < kits.length; i++) this.paintRow("kit", kits[i], state.kit);
    const item = this.selected();
    el("shopName").textContent = item.name;
    el("shopBlurb").textContent = item.blurb;
    const act = el("shopAct");
    const have = this.owned(item);
    const on = this.equipped(item);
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
    this.applyPreview(item);
  }

  paintRow(kind, item, equippedId) {
    const row = this.rows[kind + ":" + item.id];
    if (!row) return;
    const owned = (kind === "kit" ? this.state.kits : this.state.skins).indexOf(item.id) >= 0;
    row.btn.classList.toggle("on", item.id === equippedId);
    row.btn.classList.toggle("sel", this.kind === kind && this.sel === item.id);
    row.price.textContent = item.id === equippedId ? "On" : owned ? "Yours" : String(item.price);
  }

  applyPreview(item) {
    const p = this.plane;
    if (this.kind === "skin") {
      p.color = item.color;
      p.accent = item.accent;
      p.trim = item.trim;
      p.mark = item.mark;
    } else {
      const skin = skinById(this.state.skin);
      p.color = skin.color;
      p.accent = skin.accent;
      p.trim = skin.trim;
      p.mark = skin.mark;
    }
  }

  act() {
    const item = this.selected();
    const state = this.state;
    const have = this.owned(item);
    if (!have) {
      if (state.coins < item.price) return;
      state.coins -= item.price;
      if (this.kind === "kit") state.kits.push(item.id);
      else state.skins.push(item.id);
    }
    if (this.kind === "kit") state.kit = item.id;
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
    p.burning = !this.reduced && kitDemo === "tank";
    p.overT = 0;
    p.flash = !this.reduced && kitDemo === "quick" && Math.sin(t * 16) > 0.2 ? 0.05 : 0;
    if (this.reduced) p.bank = kitDemo === "rudder" ? 0.45 : 0.18;
    else if (kitDemo === "rudder") p.bank = Math.sin(t * 0.9) * 0.62;
    else p.bank = Math.sin(t * 0.7) * 0.35;
    ctx.save();
    ctx.translate(w * 0.5, h * 0.56);
    const s = Math.min(w, h) / 70;
    ctx.scale(s, s);
    ctx.rotate(this.reduced ? -0.2 : Math.sin(t * 0.45) * 0.4);
    paintInkPlane(ctx, p, t, this.reduced);
    ctx.restore();
  }
}
