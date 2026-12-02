/**
 * Corruption cases for the hangar save. No browser, no network.
 */
import { loadHangar, normalizeHangar, openSession, persistSession, saveHangar } from "../js/store.js";

function assert(cond, msg) {
  if (!cond) {
    console.error("FAIL", msg);
    process.exit(1);
  }
}

const fresh = normalizeHangar(null);
assert(fresh.coins === 0 && fresh.skin === "redtail" && fresh.kit === "stock", "null becomes the default hangar");
assert(fresh.skins.indexOf("redtail") >= 0 && fresh.kits.indexOf("stock") >= 0, "defaults stay owned");

const junk = normalizeHangar("nope");
assert(junk.skin === "redtail" && junk.coins === 0, "a string is ignored");

const future = normalizeHangar({ v: 9, coins: 500, skin: "coal" });
assert(future.coins === 0 && future.skin === "redtail", "an unknown version is not trusted");

const torn = normalizeHangar({
  v: 1,
  coins: 12.6,
  skins: ["nope", "harbour", "harbour"],
  kits: null,
  skin: "harbour",
  kit: "nope",
});
assert(torn.coins === 13, "coins round");
assert(torn.skins.indexOf("harbour") >= 0 && torn.skins.indexOf("redtail") >= 0, "unknown skins drop, the free one stays");
assert(torn.skins.length === 2, "duplicate skins collapse");
assert(torn.skin === "harbour", "a known equipped skin is kept");
assert(torn.kit === "stock", "an unknown kit falls back");

const moved = normalizeHangar({ v: 1, coins: 40, skins: ["redtail", "harbour"], kits: ["stock"], skin: "harbour", kit: "stock" });
assert(moved.v === 2 && moved.coins === 40 && moved.skin === "harbour", "a version 1 purse migrates");
assert(moved.ups.engine === 0 && moved.trail === "cloth" && moved.perk === "none", "migrated saves start with no upgrades");

const kept = normalizeHangar({ v: 1, coins: -4, skins: ["redtail"], skin: "lark", kit: "tank", kits: ["stock"] });
assert(kept.coins === 0, "negative coins clamp");
assert(kept.skins.indexOf("lark") >= 0 && kept.skin === "lark", "an equipped skin missing from the list is restored");
assert(kept.kits.indexOf("tank") >= 0 && kept.kit === "tank", "an equipped kit missing from the list is restored");

const cap = normalizeHangar({ v: 1, coins: 1e12, skin: "redtail", kit: "stock" });
assert(cap.coins === 999999, "coins cap");

const saved = {
  v: 2,
  coins: 200,
  skins: ["redtail"],
  kits: ["stock"],
  skin: "redtail",
  kit: "stock",
  ups: { engine: 1, agility: 1, armor: 0, guns: 0, magnet: 0 },
};
const disk = JSON.stringify(saved);
let writes = 0;
const hadStorage = "localStorage" in globalThis;
const oldStorage = globalThis.localStorage;
globalThis.localStorage = {
  getItem() { return disk; },
  setItem() { writes += 1; },
};
const qa = openSession(saved, true);
const purse = qa.hangar;
const ups = purse.ups;
assert(purse.coins === 1200, "qa adds its coins once");
purse.coins = 50;
purse.ups.engine = 3;
purse.ups.agility = 3;
purse.ups.armor = 3;
purse.ups.guns = 3;
purse.ups.magnet = 3;
const stayed = persistSession(qa);
persistSession(qa);
saveHangar(purse);
normalizeHangar({ v: 1, coins: 10, skin: "redtail", kit: "stock" });
loadHangar();
assert(stayed === purse && stayed.ups === ups, "qa keeps the same purse object");
assert(purse.ups.engine === 3 && purse.ups.magnet === 3 && purse.coins === 50, "a qa visit survives back and fly");
assert(writes === 0, "qa purchases wrote the purse");
assert(JSON.parse(disk).ups.engine === 1, "qa rewrote the saved engine");

const live = openSession(saved, false);
live.hangar.coins -= 50;
live.hangar.ups.engine = 2;
globalThis.localStorage = {
  getItem() { return null; },
  setItem() { writes += 1; },
};
persistSession(live);
assert(writes === 1, "a normal save did not write");
globalThis.localStorage = oldStorage;
if (!hadStorage) delete globalThis.localStorage;
assert(live.hangar.coins === 150 && live.hangar.ups.engine === 2, "a normal save keeps the spend");

console.log("hangar save ok");
