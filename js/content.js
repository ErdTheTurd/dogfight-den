/** Static data: palette, roster, weapon timings. No wings.io assets. */

/**
 * The sky has no edge. The world is tiled in CHUNK squares for the drawn
 * map, and the sim shifts its local origin by whole chunks when the player
 * strays (a floating origin), so numbers stay small however far you fly.
 */
export const CHUNK = 1024;
/** Shift the local origin once the player is this far from it on an axis. */
export const REBASE_AT = 3 * CHUNK;
/** Bots farther than this from the action turn back toward it. */
export const LEASH_R = 1200;
/** Bots and crates farther than this from the action are moved closer. */
export const RECYCLE_R = 2100;
/** The ground slides by at this fraction of the camera's speed. */
export const GROUND_PARALLAX = 0.82;
/** World units from the player to the radar's rim. */
export const RADAR_R = 2200;
/** Clouds wrap inside a square this far from the player on each side. */
export const CLOUD_WRAP = 2400;
export const PLANE_HP = 110;
export const PLANE_R = 17;
export const TRAIL = 18;

/** Gun mods. Shield and overdrive are separate timers, not mods. */
export const GUN = {
  NONE: 0,
  SPREAD: 1,
  MISSILE: 2,
  LASER: 3,
  FLAK: 4,
  MINE: 5,
};

export const CRATE = {
  SPREAD: 1,
  MISSILE: 2,
  LASER: 3,
  FLAK: 4,
  MINE: 5,
  SHIELD: 6,
  OVERDRIVE: 7,
};

export const GUN_NAME = ["Guns", "Spread", "Missiles", "Laser", "Flak", "Mines"];
export const GUN_TIME = [0, 8, 9, 4.2, 8, 9];
export const GUN_COLOR = ["#241c16", "#b36a12", "#9d2f2f", "#1f6f78", "#4f5d28", "#6b4428"];

export const CRATE_NAME = ["", "Spread", "Missiles", "Laser", "Flak", "Mines", "Shield", "Overdrive"];
export const CRATE_COLOR = ["", "#b36a12", "#9d2f2f", "#1f6f78", "#4f5d28", "#6b4428", "#2c5878", "#c2452d"];

/**
 * Personalities are weights, not scripts. The sim reads them every decision.
 * chase: prefer a target and lead it. dodge: respect incoming fire.
 * grab: peel off for crates. fear: keep distance and run when hurt.
 * lead: how tightly shots are aimed. range: preferred standoff.
 */
export const PERSONA = {
  ace:     { id: "ace",     chase: 1,    dodge: 0.78, grab: 0.4,  fear: 0.1,  lead: 1,    range: 280 },
  hunter:  { id: "hunter",  chase: 1,    dodge: 0.38, grab: 0.08, fear: 0.06, lead: 0.9,  range: 240 },
  dodger:  { id: "dodger",  chase: 0.62, dodge: 1,    grab: 0.15, fear: 0.28, lead: 0.72, range: 420 },
  grabber: { id: "grabber", chase: 0.4,  dodge: 0.3,  grab: 1,    fear: 0.18, lead: 0.55, range: 340 },
  coward:  { id: "coward",  chase: 0.28, dodge: 0.7,  grab: 0.22, fear: 1,    lead: 0.86, range: 560 },
};

const CREAM = "#f3ead7";
const INK = "#241c16";

/** Fixed roster. Vesper (an ace) is always seated. Colors are unique against the sand. */
export const ROSTER = [
  { name: "Vesper",  persona: "ace",     color: "#1e4d6e", accent: CREAM, trim: INK,   mark: 0 },
  { name: "Harrow",  persona: "hunter",  color: "#7a341c", accent: CREAM, trim: INK,   mark: 1 },
  { name: "Bramble", persona: "dodger",  color: "#245338", accent: CREAM, trim: INK,   mark: 2 },
  { name: "Quill",   persona: "coward",  color: "#5a3b6e", accent: CREAM, trim: INK,   mark: 3 },
  { name: "Ostler",  persona: "grabber", color: "#8a5310", accent: CREAM, trim: INK,   mark: 0 },
  { name: "Sable",   persona: "hunter",  color: "#3a342c", accent: CREAM, trim: CREAM, mark: 1 },
  { name: "Wren",    persona: "dodger",  color: "#1f5e58", accent: CREAM, trim: INK,   mark: 2 },
  { name: "Calder",  persona: "coward",  color: "#6e3148", accent: CREAM, trim: INK,   mark: 3 },
  { name: "Pike",    persona: "hunter",  color: "#243656", accent: CREAM, trim: INK,   mark: 0 },
  { name: "Nimbus",  persona: "grabber", color: "#3f4e22", accent: CREAM, trim: INK,   mark: 1 },
  { name: "Rook",    persona: "ace",     color: "#1c3d38", accent: CREAM, trim: CREAM, mark: 2 },
  { name: "Tallow",  persona: "grabber", color: "#6a5436", accent: CREAM, trim: CREAM, mark: 3 },
];

export const PLAYER_LOOK = {
  color: "#c2452d",
  accent: "#f6edd9",
  trim: "#241c16",
  mark: 0,
};

export const SPEED_MUL = {
  ace: 1.06,
  hunter: 1.1,
  dodger: 0.98,
  grabber: 1.03,
  coward: 0.94,
};

export const TURN_MUL = {
  ace: 1.08,
  hunter: 0.98,
  dodger: 1.18,
  grabber: 1,
  coward: 1.12,
};
