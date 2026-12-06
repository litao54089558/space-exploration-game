// Farlight Survey: every tunable number in one place.
// The fiction: you fly the survey skiff Kestrel through the Veil Reach, a procedurally
// charted star map. Scan sites, haul their resources back to Beaconhome station, and bank
// credits before the expedition clock runs out. Fuel and time make every route a decision:
// the richest sites sit farthest from home, and an empty tank far from help is a rescue bill.
export const STEP = 1 / 60;
export const WORLD = { width: 4400, height: 3200 };
export const STATION = { x: 2200, y: 1600, radius: 58 };
export const EXPEDITION_SECONDS = 360;
export const DEFAULT_SEED = 7;

export const SHIP = {
  radius: 14,
  thrust: 260,
  drag: 0.45,
  maxSpeed: 430,
  turnRate: 0, // the skiff faces its velocity; no separate turning
  fuelMax: 100,
  thrustBurn: 7, // fuel per second while thrusting
  hullMax: 100,
  cargoMax: 60, // resource units the hold carries
  dockRadius: 150, // within this of the station you are docked
  refuelRate: 25, // fuel per second while docked
  scanRange: 150, // distance from a site's edge where scanning works
  scanSeconds: 1.2, // channel time to finish a scan
  pingCost: 5, // fuel for one deep ping
  pingCooldown: 6,
  pingRevealSeconds: 4,
  rescueCost: 20, // credits the tug charges when you run dry
  rescueFuel: 40,
};

export const SCAN = { range: 150, seconds: 1.2 };

// Resources: what each kind is worth per unit when banked at the station.
export const RESOURCES = {
  alloy: { label: 'Alloy', unit: 'Alloy', value: 2, color: '#c8ccd4' },
  cryo: { label: 'Cryo-ice', unit: 'Cryo-ice', value: 3, color: '#7fd4ff' },
  helium: { label: 'Helium-3', unit: 'Helium-3', value: 4, color: '#ffd27f' },
  xeno: { label: 'Xenocrystal', unit: 'Xenocrystal', value: 9, color: '#c98bff' },
  relic: { label: 'Relic', unit: 'Relic', value: 15, color: '#ff9d6b' },
};

// Site kinds and how they look and pay. Gas giants also refuel a skimming ship.
export const SITE_KINDS = {
  rock: { label: 'Rocky world', resource: 'alloy', ring: false },
  ice: { label: 'Ice world', resource: 'cryo', ring: false },
  gas: { label: 'Gas giant', resource: 'helium', ring: true, refuel: true },
  derelict: { label: 'Derelict', resource: 'relic', ring: false },
  anomaly: { label: 'Anomaly', resource: 'xeno', ring: false },
};

export const PLANET_NAMES = [
  'Kethra', 'Voss Prime', 'Ilya', 'Tarsis', 'Nyx', 'Orelia', 'Cindral',
  'Halcyon', 'Merrow', 'Zephira', 'Calloway', 'Bracken', 'Sable', 'Ivo',
];
export const DERELICT_NAMES = [
  'Wreck of the Meridian', "Hulk K-9 'Dawn Chaser'", 'The Silent Ark',
];
export const ANOMALY_NAMES = ['The Choir Signal', 'Pale Bloom', 'Glass Storm'];

// How many sites of each kind the map holds; 3 start hidden and are revealed by discovery.
export const SITE_COUNT = { rock: 5, ice: 4, gas: 2, derelict: 2, anomaly: 1 };
export const HIDDEN_SITES = 3;

export const ASTEROID_FIELDS = [
  { x: 900, y: 800, radius: 420, count: 9 },
  { x: 3400, y: 2400, radius: 460, count: 10 },
  { x: 3300, y: 700, radius: 360, count: 7 },
];
export const ASTEROID = { radiusMin: 10, radiusMax: 26, speedMax: 18, damage: 8 };

export const FLARES = [
  { x: 1250, y: 2300, radius: 250 },
  { x: 3150, y: 1500, radius: 220 },
];
export const FLARE_DRAIN = 6; // hull per second inside a flare

// Ranks by banked credits at the end of the expedition.
export const RANKS = [
  { min: 900, title: 'Legend of the Veil' },
  { min: 600, title: 'Master Cartographer' },
  { min: 350, title: 'Pathfinder' },
  { min: 150, title: 'Star Chartist' },
  { min: 0, title: 'Greenhorn Scout' },
];

export function rankFor(credits) {
  for (const rank of RANKS) if (credits >= rank.min) return rank.title;
  return RANKS[RANKS.length - 1].title;
}

// Screen names shared by main.js, render.js and shots.js.
export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
