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
