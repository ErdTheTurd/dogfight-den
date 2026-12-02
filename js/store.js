/**
 * Hangar save. The only reader and writer of coins, owned items, and the equipped loadout.
 * The shape is versioned so a later sync can copy this object. This file does not talk to a server.
 */

import { isKit, isSkin } from "./catalog.js";

export const HANGAR_KEY = "dogfight-den-hangar";
export const HANGAR_VERSION = 1;
const COIN_CAP = 999999;

export function defaultHangar() {
  return {
    v: HANGAR_VERSION,
    coins: 0,
    skins: ["redtail"],
    kits: ["stock"],
    skin: "redtail",
    kit: "stock",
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
export function normalizeHangar(raw) {
  if (!raw || typeof raw !== "object" || raw.v !== HANGAR_VERSION) return defaultHangar();
  const skins = takeIds(raw.skins, isSkin, "redtail");
  const kits = takeIds(raw.kits, isKit, "stock");
  let skin = typeof raw.skin === "string" ? raw.skin : "redtail";
  let kit = typeof raw.kit === "string" ? raw.kit : "stock";
  if (!isSkin(skin)) skin = "redtail";
  if (!isKit(kit)) kit = "stock";
  if (skins.indexOf(skin) < 0) skins.push(skin);
  if (kits.indexOf(kit) < 0) kits.push(kit);
  return {
    v: HANGAR_VERSION,
    coins: coinsOf(raw.coins),
    skins,
    kits,
    skin,
    kit,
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

export function saveHangar(state) {
  const clean = normalizeHangar(state);
  try {
    localStorage.setItem(HANGAR_KEY, JSON.stringify(clean));
  } catch (err) {
    /* private mode can refuse; the sortie still runs and the purse stays in memory */
  }
  return clean;
}
