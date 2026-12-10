/**
 * Hangar catalog. Prices are coins earned in the den.
 * Kits are sidegrades: one equipped at a time, small enough that aim still decides a fight.
 */

export const SKINS = [
  {
    id: "redtail",
    name: "Redtail",
    price: 0,
    blurb: "The den's own red. Cream canopy, ink along the nose.",
    color: "#c2452d",
    accent: "#f6edd9",
    trim: "#241c16",
    mark: 0,
    trail: "rgba(90,42,30,0.42)",
  },
  {
    id: "lark",
    name: "Ink Lark",
    price: 80,
    blurb: "Paper cloth and a black bill. The trail stays the colour of ink.",
    color: "#e4d3b4",
    accent: "#2a2118",
    trim: "#2a2118",
    mark: 1,
    trail: "rgba(42,33,24,0.5)",
  },
  {
    id: "harbour",
    name: "Harbour",
    price: 110,
    blurb: "Prussian blue from the chart, cream canopy, a blue contrail.",
    color: "#1e4d6e",
    accent: "#f3ead7",
    trim: "#241c16",
    mark: 2,
    trail: "rgba(30,77,110,0.55)",
  },
  {
    id: "finch",
    name: "Sap Finch",
    price: 140,
    blurb: "Hedge green with a pale stripe and a leaf on the nose.",
    color: "#2c5a3a",
    accent: "#e7f0d4",
    trim: "#1c2e22",
    mark: 5,
    trail: "rgba(36,90,52,0.5)",
  },
  {
    id: "kiln",
    name: "Kiln Ochre",
    price: 170,
    blurb: "Fired clay. The contrail goes amber when you are not burning.",
    color: "#b36a12",
    accent: "#f6edd9",
    trim: "#3a2410",
    mark: 3,
    trail: "rgba(179,106,18,0.55)",
  },
  {
    id: "plum",
    name: "Plum Bill",
    price: 200,
    blurb: "A dark fruit red, cream eye, plum smoke behind.",
    color: "#6e3148",
    accent: "#f6edd9",
    trim: "#241c16",
    mark: 4,
    trail: "rgba(110,49,72,0.52)",
  },
  {
    id: "coal",
    name: "Night Coal",
    price: 240,
    blurb: "Charcoal cloth, chalk marks, a pale contrail.",
    color: "#2c2824",
    accent: "#f4efe4",
    trim: "#f4efe4",
    mark: 1,
    trail: "rgba(244,239,228,0.62)",
  },
  {
    id: "gull",
    name: "Salt Gull",
    price: 260,
    blurb: "Sailcloth white, ink along the bill, a gull scratched on the nose.",
    color: "#efe4cf",
    accent: "#f7f1e4",
    trim: "#2a2118",
    mark: 2,
    trail: "rgba(90,78,62,0.4)",
  },
  {
    id: "jay",
    name: "Copper Jay",
    price: 300,
    blurb: "Beaten copper and a cream eye. The nose carries a small jay.",
    color: "#8d4a32",
    accent: "#f3e6d4",
    trim: "#3a2418",
    mark: 3,
    trail: "rgba(122,62,40,0.5)",
  },
  {
    id: "wren",
    name: "Hedge Wren",
    price: 340,
    blurb: "Olive from the hedge, a pale stripe, a leaf on the cowl.",
    color: "#3d4a28",
    accent: "#e4ecd4",
    trim: "#1c2414",
    mark: 5,
    trail: "rgba(48,62,32,0.5)",
  },
  {
    id: "bone",
    name: "Bone Bill",
    price: 380,
    blurb: "Old bone and rust. The bill is the colour of a dried field.",
    color: "#d7c4a4",
    accent: "#f6edd9",
    trim: "#7a341c",
    mark: 0,
    trail: "rgba(122,52,28,0.4)",
  },
];

export const KITS = [
  {
    id: "stock",
    name: "Standard issue",
    price: 0,
    blurb: "The plane as it left the shed. No extra cloth, no extra tank.",
    fireMul: 1,
    fuelDrain: 1.15,
    fuelFill: 2.05,
    brakeMul: 1,
    turnMul: 1,
    hp: 110,
  },
  {
    id: "tank",
    name: "Long tank",
    price: 90,
    blurb: "The burn lasts longer. It takes a little longer to fill again.",
    fireMul: 1,
    fuelDrain: 1.55,
    fuelFill: 2.55,
    brakeMul: 1,
    turnMul: 1,
    hp: 110,
  },
  {
    id: "rudder",
    name: "Hard rudder",
    price: 110,
    blurb: "Braking turns a little tighter. You do not slow any more than usual.",
    fireMul: 1,
    fuelDrain: 1.15,
    fuelFill: 2.05,
    brakeMul: 1.14,
    turnMul: 1,
    hp: 110,
  },
  {
    id: "quick",
    name: "Quick guns",
    price: 130,
    blurb: "A shorter pause between shots. About a tenth, and nothing else.",
    fireMul: 0.92,
    fuelDrain: 1.15,
    fuelFill: 2.05,
    brakeMul: 1,
    turnMul: 1,
    hp: 110,
  },
  {
    id: "quilt",
    name: "Quilted cloth",
    price: 160,
    blurb: "Ten more hits of cloth, from the next life. The wings turn a little slower.",
    fireMul: 1,
    fuelDrain: 1.15,
    fuelFill: 2.05,
    brakeMul: 1,
    turnMul: 0.96,
    hp: 120,
  },
];

const skinMap = Object.create(null);
const kitMap = Object.create(null);
for (let i = 0; i < SKINS.length; i++) skinMap[SKINS[i].id] = SKINS[i];
for (let i = 0; i < KITS.length; i++) kitMap[KITS[i].id] = KITS[i];

export function skinById(id) {
  return skinMap[id] || SKINS[0];
}

export function kitById(id) {
  return kitMap[id] || KITS[0];
}

export function isSkin(id) {
  return !!skinMap[id];
}

export function isKit(id) {
  return !!kitMap[id];
}

export const PLANE_ICON =
  "M4 18 C 9 15, 16 11, 24 7 L 27 10 C 18 13, 11 17, 7 20 Z M 44 18 C 39 15, 32 11, 24 7 L 21 10 C 30 13, 37 17, 41 20 Z";

export const KIT_ICON = {
  stock: "M6 20 C 10 16, 14 12, 22 8 L 26 11 C 18 14, 12 18, 9 21 Z M 42 20 C 38 16, 34 12, 26 8 L 22 11 C 30 14, 36 18, 39 21 Z",
  tank: "M11 12 H 28 C 33 12, 36 14, 36 17 C 36 20, 33 22, 28 22 H 11 C 9 22, 7 20, 7 17 C 7 14, 9 12, 11 12 Z M 33 14 H 40 V 18 H 34",
  rudder: "M8 20 C 16 8, 30 7, 42 15 C 30 13, 18 16, 8 20 Z M 30 15 L 36 22 L 28 18 Z",
  quick: "M7 16 L 16 9 L 18 15 L 27 8 L 29 16 L 41 11 L 39 19 L 8 19 Z",
  quilt: "M9 8 H 39 V 21 H 9 Z",
};

export const KIT_FILL = {
  stock: "#c2452d",
  tank: "#b36a12",
  rudder: "#1e4d6e",
  quick: "#2a2118",
  quilt: "#e7d3b0",
};

/** Three bought steps each. The gains are large on purpose. */
export const UPGRADES = [
  {
    id: "engine",
    name: "Engine",
    blurb: "Fifteen percent more cruise, and the burn stays in proportion.",
    prices: [50, 130, 230],
  },
  {
    id: "agility",
    name: "Agility",
    blurb: "Twenty percent quicker turns a step, with a deeper bank.",
    prices: [55, 140, 250],
  },
  {
    id: "armor",
    name: "Armor",
    blurb: "A quarter more cloth a step, from the next life. Plates show on the wings.",
    prices: [60, 140, 240],
  },
  {
    id: "guns",
    name: "Guns",
    blurb: "Fifteen percent heavier bullets and a tenth faster fire, each step.",
    prices: [65, 150, 260],
  },
  {
    id: "magnet",
    name: "Magnet",
    blurb: "Crates are drawn in from a wide circle. At the top the reach is 300.",
    prices: [45, 120, 210],
  },
];

export const TRAILS = [
  {
    id: "cloth",
    name: "Cloth smoke",
    price: 0,
    blurb: "The trail that belongs to the paint. Ink, paper, or the livery's own colour.",
  },
  {
    id: "chalk",
    name: "Chalk dust",
    price: 90,
    blurb: "A pale chalk line, as if the plane dragged a stick across the chart.",
  },
  {
    id: "rust",
    name: "Rust thread",
    price: 140,
    blurb: "A broken rust thread. Short dashes, the colour of old rust.",
  },
];

export const PERKS = [
  {
    id: "none",
    name: "Bare guns",
    price: 0,
    blurb: "You start on the plain gun. Crates still change it later.",
    gun: 0,
  },
  {
    id: "spread",
    name: "Opening spread",
    price: 70,
    blurb: "The first ten seconds are the wide gun.",
    gun: 1,
  },
  {
    id: "missile",
    name: "Opening rockets",
    price: 110,
    blurb: "The first ten seconds carry the short rockets.",
    gun: 2,
  },
  {
    id: "laser",
    name: "Opening lance",
    price: 130,
    blurb: "The first ten seconds are the lance.",
    gun: 3,
  },
  {
    id: "flak",
    name: "Opening flak",
    price: 90,
    blurb: "The first ten seconds throw flak.",
    gun: 4,
  },
  {
    id: "mine",
    name: "Opening mines",
    price: 80,
    blurb: "The first ten seconds drop mines.",
    gun: 5,
  },
];

const upMap = Object.create(null);
const trailMap = Object.create(null);
const perkMap = Object.create(null);
for (let i = 0; i < UPGRADES.length; i++) upMap[UPGRADES[i].id] = UPGRADES[i];
for (let i = 0; i < TRAILS.length; i++) trailMap[TRAILS[i].id] = TRAILS[i];
for (let i = 0; i < PERKS.length; i++) perkMap[PERKS[i].id] = PERKS[i];

export function upById(id) {
  return upMap[id] || UPGRADES[0];
}

export function trailById(id) {
  return trailMap[id] || TRAILS[0];
}

export function perkById(id) {
  return perkMap[id] || PERKS[0];
}

export function isTrail(id) {
  return !!trailMap[id];
}

export function isPerk(id) {
  return !!perkMap[id];
}

export function emptyUps() {
  return { engine: 0, agility: 0, armor: 0, guns: 0, magnet: 0 };
}

export function upgradeStats(ups) {
  const src = ups || emptyUps();
  const tier = (id) => {
    const n = src[id] | 0;
    return n < 0 ? 0 : n > 3 ? 3 : n;
  };
  const engine = tier("engine");
  const agility = tier("agility");
  const armor = tier("armor");
  const guns = tier("guns");
  const magnet = tier("magnet");
  return {
    speedMul: 1 + 0.15 * engine,
    turnMul: 1 + 0.2 * agility,
    hpMul: 1 + 0.25 * armor,
    fireMul: 1 / (1 + 0.1 * guns),
    dmgMul: 1 + 0.15 * guns,
    magnet: [90, 150, 220, 300][magnet],
  };
}

const CRUISE = 460;
const TURN_DPS = 3.25 * 180 / Math.PI;
const HULL = 110;
const HIT = 10;

function upsAt(id, tier) {
  const ups = emptyUps();
  const t = tier < 0 ? 0 : tier > 3 ? 3 : tier;
  ups[id] = t;
  return ups;
}

/** Current stat against the next step. Fill is 0 at step 0 and 1 at step 3. */
export function upgradeFace(id, tier) {
  const t = tier < 0 ? 0 : tier > 3 ? 3 : tier | 0;
  const now = upgradeStats(upsAt(id, t));
  const nxt = t < 3 ? upgradeStats(upsAt(id, t + 1)) : null;
  let label = "Stat";
  let cur = 0;
  let next = 0;
  if (id === "engine") {
    label = "Speed";
    cur = Math.round(CRUISE * now.speedMul);
    next = nxt ? Math.round(CRUISE * nxt.speedMul) : 0;
  } else if (id === "agility") {
    label = "Turn";
    cur = Math.round(TURN_DPS * now.turnMul);
    next = nxt ? Math.round(TURN_DPS * nxt.turnMul) : 0;
  } else if (id === "armor") {
    label = "Cloth";
    cur = Math.round(HULL * now.hpMul);
    next = nxt ? Math.round(HULL * nxt.hpMul) : 0;
  } else if (id === "guns") {
    label = "Hit";
    cur = Math.round(HIT * now.dmgMul);
    next = nxt ? Math.round(HIT * nxt.dmgMul) : 0;
  } else if (id === "magnet") {
    label = "Reach";
    cur = Math.round(now.magnet);
    next = nxt ? Math.round(nxt.magnet) : 0;
  }
  return {
    text: next ? label + " " + cur + " → " + next : label + " " + cur,
    now: t / 3,
    next: t < 3 ? (t + 1) / 3 : 1,
  };
}
