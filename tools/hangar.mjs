/**
 * Corruption cases for the hangar save. No browser, no network.
 */
import { normalizeHangar } from "../js/store.js";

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

console.log("hangar save ok");
