/**
 * Hangar save. The only reader and writer of coins, owned items, and the equipped loadout.
 * The shape is versioned so a later sync can copy this object. This file does not talk to a server.
 */

import { emptyUps, isKit, isPerk, isSkin, isTrail } from "./catalog.js";

export const HANGAR_KEY = "dogfight-den-hangar";
export const HANGAR_VERSION = 2;
const COIN_CAP = 999999;

export function defaultHangar() {
  return {
    v: HANGAR_VERSION,
    coins: 0,
    skins: ["redtail"],
    kits: ["stock"],
    skin: "redtail",
    kit: "stock",
    ups: emptyUps(),
    trails: ["cloth"],
    trail: "cloth",
    perks: ["none"],
    perk: "none",
  };
}

function takeIds(list, ok, always) {
  const out = [];
  const seen = Object.create(null);
  const src = Array.isArray(list) ? list : [];
  for (let i = 0; i < src.length; i++) {
    const id = src[i];
    if (typeof id !== "string" || !ok(id) || seen[id]) continue;
    seen[id] = true;
    out.push(id);
  }
  if (!seen[always]) out.unshift(always);
  return out;
}

function coinsOf(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0;
  let n = Math.round(value);
  if (n < 0) n = 0;
  if (n > COIN_CAP) n = COIN_CAP;
  return n;
}

/**
 * Accepts parsed JSON or anything else. Unknown versions and broken shapes
 * become a fresh hangar. A known id that is equipped but missing from the
 * owned list is kept, so a torn array does not strip a purchase.
 */
function upsOf(raw) {
  const base = emptyUps();
  const src = raw && typeof raw === "object" ? raw : {};
  const ids = ["engine", "agility", "armor", "guns", "magnet"];
  for (let i = 0; i < ids.length; i++) {
    const n = src[ids[i]];
    if (typeof n !== "number" || !Number.isFinite(n)) continue;
    let t = Math.round(n);
    if (t < 0) t = 0;
    if (t > 3) t = 3;
    base[ids[i]] = t;
  }
  return base;
}

export function normalizeHangar(raw) {
  if (!raw || typeof raw !== "object" || (raw.v !== 1 && raw.v !== 2)) return defaultHangar();
  const skins = takeIds(raw.skins, isSkin, "redtail");
  const kits = takeIds(raw.kits, isKit, "stock");
  const trails = takeIds(raw.trails, isTrail, "cloth");
  const perks = takeIds(raw.perks, isPerk, "none");
  let skin = typeof raw.skin === "string" ? raw.skin : "redtail";
  let kit = typeof raw.kit === "string" ? raw.kit : "stock";
  let trail = typeof raw.trail === "string" ? raw.trail : "cloth";
  let perk = typeof raw.perk === "string" ? raw.perk : "none";
  if (!isSkin(skin)) skin = "redtail";
  if (!isKit(kit)) kit = "stock";
  if (!isTrail(trail)) trail = "cloth";
  if (!isPerk(perk)) perk = "none";
  if (skins.indexOf(skin) < 0) skins.push(skin);
  if (kits.indexOf(kit) < 0) kits.push(kit);
  if (trails.indexOf(trail) < 0) trails.push(trail);
  if (perks.indexOf(perk) < 0) perks.push(perk);
  return {
    v: HANGAR_VERSION,
    coins: coinsOf(raw.coins),
    skins,
    kits,
    skin,
    kit,
    ups: upsOf(raw.ups),
    trails,
    trail,
    perks,
    perk,
  };
}

export function loadHangar() {
  try {
    const raw = localStorage.getItem(HANGAR_KEY);
    if (!raw) return defaultHangar();
    return normalizeHangar(JSON.parse(raw));
  } catch (err) {
    return defaultHangar();
  }
}

let blockSave = false;

export function saveHangar(state) {
  const clean = normalizeHangar(state);
  if (blockSave) return clean;
  try {
    localStorage.setItem(HANGAR_KEY, JSON.stringify(clean));
  } catch (err) {
    /* private mode can refuse; the sortie still runs and the purse stays in memory */
  }
  return clean;
}

/**
 * One hangar object for the whole page load. QA adds its coins once.
 * Later purchases and earnings mutate this same object.
 */
export function openSession(raw, qa) {
  const on = !!qa;
  blockSave = on;
  const hangar = normalizeHangar(raw);
  if (on) {
    hangar.coins += 1000;
    if (hangar.coins > COIN_CAP) hangar.coins = COIN_CAP;
  }
  return { hangar, qa: on };
}

function writeUps(dst, src) {
  dst.engine = src.engine;
  dst.agility = src.agility;
  dst.armor = src.armor;
  dst.guns = src.guns;
  dst.magnet = src.magnet;
}

/**
 * QA never touches storage and never rebuilds the purse.
 * A normal save copies normalized fields back into the same object,
 * so the shop and the sortie keep holding the session purse.
 */
export function persistSession(session) {
  if (!session || !session.hangar) return null;
  if (session.qa) return session.hangar;
  const clean = saveHangar(session.hangar);
  const hangar = session.hangar;
  hangar.v = clean.v;
  hangar.coins = clean.coins;
  hangar.skin = clean.skin;
  hangar.kit = clean.kit;
  hangar.trail = clean.trail;
  hangar.perk = clean.perk;
  hangar.skins = clean.skins;
  hangar.kits = clean.kits;
  hangar.trails = clean.trails;
  hangar.perks = clean.perks;
  if (!hangar.ups) hangar.ups = emptyUps();
  writeUps(hangar.ups, clean.ups);
  return hangar;
}
