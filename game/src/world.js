// Farlight Survey's world: generation of the Reach and the rules that move it.
// One fixed timestep (STEP) advances physics, fuel, scanning, banking, hazards and the
// expedition clock. Nothing here reads the clock, the network or the DOM: the same seed
// and the same inputs always play the same game, which is what makes the screenshots
// reproducible.
import {
  ASTEROID, ASTEROID_FIELDS, ANOMALY_NAMES, DERELICT_NAMES, EXPEDITION_SECONDS,
  FLARES, FLARE_DRAIN, HIDDEN_SITES, PLANET_NAMES, RESOURCES, SHIP, SITE_COUNT,
  SITE_KINDS, STATION, WORLD,
} from './config.js';
import { clamp, dist, int, makeRng, pick, range, shuffled } from './random.js';

export const EVENT_SCAN_DONE = 'scanDone';
export const EVENT_DOCK = 'dock';
export const EVENT_BANK = 'bank';
export const EVENT_DAMAGE = 'damage';
export const EVENT_ALARM = 'alarm';
export const EVENT_RESCUE = 'rescue';
export const EVENT_PING = 'ping';
export const EVENT_CLICK = 'click';

const ROCK_COLORS = ['#b0724f', '#8a6f5c', '#a8543f', '#7d5a4a', '#9c6644'];
const ICE_COLORS = ['#9fd8ef', '#bfe6f5', '#8ec8e8', '#a8d8e8'];
const GAS_COLORS = ['#d9a05b', '#c98a6b', '#e0b070'];
const ANOMALY_COLOR = '#c98bff';
const DERELICT_COLOR = '#8b93a3';

function siteRadius(rng, kind) {
  if (kind === 'gas') return int(rng, 52, 64);
  if (kind === 'derelict') return 24;
  if (kind === 'anomaly') return 30;
  if (kind === 'ice') return int(rng, 28, 40);
  return int(rng, 30, 44);
}

function siteUnits(rng, kind) {
  if (kind === 'gas') return int(rng, 14, 22);
  if (kind === 'derelict') return 1;
  if (kind === 'anomaly') return int(rng, 6, 10);
  if (kind === 'ice') return int(rng, 10, 16);
  return int(rng, 10, 18);
}

function siteColor(rng, kind) {
  if (kind === 'gas') return pick(rng, GAS_COLORS);
  if (kind === 'ice') return pick(rng, ICE_COLORS);
  if (kind === 'derelict') return DERELICT_COLOR;
  if (kind === 'anomaly') return ANOMALY_COLOR;
  return pick(rng, ROCK_COLORS);
}

/** Build the Reach for `seed`: station, sites, asteroids, flares, stars, nebulae. */
export function generateWorld(seed) {
  const rng = makeRng(seed);
  // Positions first: far apart, clear of the station, inside the map.
  const positions = [];
  let guard = 0;
  while (positions.length < 14 && guard < 4000) {
    guard += 1;
    const x = range(rng, 320, WORLD.width - 320);
    const y = range(rng, 320, WORLD.height - 320);
    if (dist(x, y, STATION.x, STATION.y) < 420) continue;
    if (positions.some((p) => dist(x, y, p.x, p.y) < 430)) continue;
    positions.push({ x, y });
  }
  // Richer sites sit farther from home: the map rewards going further.
  positions.sort((a, b) => dist(a.x, a.y, STATION.x, STATION.y) - dist(b.x, b.y, STATION.x, STATION.y));
  const kindOrder = [
    ...Array(SITE_COUNT.rock).fill('rock'),
    ...Array(SITE_COUNT.ice).fill('ice'),
    ...Array(SITE_COUNT.gas).fill('gas'),
    ...Array(SITE_COUNT.derelict).fill('derelict'),
    ...Array(SITE_COUNT.anomaly).fill('anomaly'),
  ];
  const planetNames = shuffled(rng, PLANET_NAMES);
  const derelictNames = shuffled(rng, DERELICT_NAMES);
  const anomalyNames = shuffled(rng, ANOMALY_NAMES);
  let planetIndex = 0;
  let derelictIndex = 0;
  let anomalyIndex = 0;
  const sites = positions.map((pos, i) => {
    const kind = kindOrder[i];
    const name = kind === 'derelict'
      ? derelictNames[derelictIndex++ % derelictNames.length]
      : kind === 'anomaly'
        ? anomalyNames[anomalyIndex++ % anomalyNames.length]
        : planetNames[planetIndex++ % planetNames.length];
    return {
      id: i,
      name,
      kind,
      x: pos.x,
      y: pos.y,
      radius: siteRadius(rng, kind),
      color: siteColor(rng, kind),
      band: kind === 'gas' ? pick(rng, ['#8a5a2b', '#7a6a8a', '#a86a4a']) : null,
      resource: SITE_KINDS[kind].resource,
      units: siteUnits(rng, kind),
      charted: false,
      hidden: false,
      revealed: true,
      marked: false,
    };
  });
  // Hide three far sites: the anomaly and the two farthest others. Charting an anomaly or
  // a derelict triangulates one hidden site back onto the chart.
  const hideOrder = sites
    .filter((s) => s.kind === 'anomaly' || s.kind === 'derelict' || s.kind === 'gas')
    .sort((a, b) => dist(b.x, b.y, STATION.x, STATION.y) - dist(a.x, a.y, STATION.x, STATION.y));
  for (let i = 0; i < HIDDEN_SITES && i < hideOrder.length; i += 1) {
    hideOrder[i].hidden = true;
    hideOrder[i].revealed = false;
  }

  const asteroids = [];
  for (const field of ASTEROID_FIELDS) {
    for (let i = 0; i < field.count; i += 1) {
      const angle = range(rng, 0, Math.PI * 2);
      const r = range(rng, 0, field.radius);
      asteroids.push({
        x: field.x + Math.cos(angle) * r,
        y: field.y + Math.sin(angle) * r,
        vx: range(rng, -ASTEROID.speedMax, ASTEROID.speedMax),
        vy: range(rng, -ASTEROID.speedMax, ASTEROID.speedMax),
        radius: int(rng, ASTEROID.radiusMin, ASTEROID.radiusMax),
        rot: range(rng, 0, Math.PI * 2),
        spin: range(rng, -0.4, 0.4),
      });
    }
  }

  const stars = [];
  for (let i = 0; i < 520; i += 1) {
    stars.push({
      x: range(rng, 0, WORLD.width), y: range(rng, 0, WORLD.height),
      r: range(rng, 0.6, 2.1), tw: range(rng, 0, Math.PI * 2), layer: i % 3,
    });
  }
  const nebulae = [
    { x: 700, y: 600, r: 900, color: '88,60,160' },
    { x: 3700, y: 900, r: 800, color: '40,90,140' },
    { x: 1200, y: 2700, r: 850, color: '150,60,80' },
    { x: 3400, y: 2700, r: 750, color: '50,110,90' },
    { x: 2200, y: 1600, r: 1100, color: '60,60,120' },
  ];

  return {
    seed,
    sites,
    asteroids,
    flares: FLARES.map((f, i) => ({ ...f, phase: range(rng, 0, Math.PI * 2), index: i })),
    stars,
    nebulae,
  };
}

/** Fresh expedition state for a generated world. */
export function createState(world) {
  return {
    world,
    time: 0,
    clock: EXPEDITION_SECONDS,
    screen: 'title',
    ship: {
      x: STATION.x + 120, y: STATION.y + 40, vx: 0, vy: 0, angle: -Math.PI / 2,
      fuel: SHIP.fuelMax, hull: SHIP.hullMax, cargo: {}, cargoUnits: 0,
      docked: false, thrusting: false,
    },
    credits: 0,
    log: [{ t: 0, text: 'Expedition started. Chart sites, haul home, bank before the clock runs out.' }],
    scan: null, // { site, progress }
    ping: { cooldown: 0, revealUntil: -1, bearing: 0, distance: 0 },
    banner: null, // { text, sub, until }
    events: [],
    invulnerableUntil: -1,
    rescueTimer: 0,
    chartedCount: 0,
    bankedTotal: 0,
    rescued: 0,
    over: null, // { reason: 'clock' | 'hull' }
    waypoint: null, // { x, y } set by mouse click
    targetSite: null, // site id clicked as a target
  };
}

export function cargoValue(state) {
  let total = 0;
  for (const [resource, units] of Object.entries(state.ship.cargo)) {
    total += units * RESOURCES[resource].value;
  }
  return total;
}

export function addLog(state, text) {
  state.log.push({ t: state.time, text });
  if (state.log.length > 40) state.log.splice(0, state.log.length - 40);
}

function formatClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function clockText(state) {
  return formatClock(state.clock);
}

/** Reveal the nearest still-hidden site, with a log line and a banner. */
function revealHiddenSite(state, reason) {
  const hidden = state.world.sites.filter((s) => s.hidden && !s.revealed);
  if (hidden.length === 0) return false;
  hidden.sort((a, b) => dist(a.x, a.y, state.ship.x, state.ship.y) - dist(b.x, b.y, state.ship.x, state.ship.y));
  const site = hidden[0];
  site.revealed = true;
  addLog(state, `Signal triangulated (${reason}): ${site.name} is on the chart.`);
  state.banner = { text: `NEW SITE: ${site.name.toUpperCase()}`, sub: `${SITE_KINDS[site.kind].label} — plotted on your chart`, until: state.time + 3.5 };
  return true;
}

/** Finish a scan: take the site's resources, log it, and maybe reveal a hidden site. */
function completeScan(state, site) {
  site.charted = true;
  state.chartedCount += 1;
  const resource = RESOURCES[site.resource];
  const space = SHIP.cargoMax - state.ship.cargoUnits;
  const take = Math.min(site.units, Math.max(0, space));
  if (take > 0) {
    state.ship.cargo[site.resource] = (state.ship.cargo[site.resource] || 0) + take;
    state.ship.cargoUnits += take;
  }
  const left = site.units - take;
  site.units = left;
  const foundText = take > 0
    ? `Charted ${site.name}: +${take} ${resource.label}${left > 0 ? ` (hold full, ${left} left behind)` : ''}.`
    : `Charted ${site.name}: hold full, nothing taken.`;
  addLog(state, foundText);
  state.banner = {
    text: `DISCOVERED: ${site.name.toUpperCase()}`,
    sub: take > 0 ? `+${take} ${resource.label}  ·  ${resource.value} cr each at Beaconhome` : 'Hold full — bank your cargo at Beaconhome',
    until: state.time + 3.5,
  };
  state.events.push(EVENT_SCAN_DONE);
  if (site.kind === 'anomaly' || site.kind === 'derelict') revealHiddenSite(state, site.kind === 'anomaly' ? 'anomaly resonance' : 'derelict star chart');
  // A derelict's chart also marks the richest uncharted site.
  if (site.kind === 'derelict') {
    const rich = state.world.sites
      .filter((s) => !s.charted && s.revealed)
      .sort((a, b) => (b.units * RESOURCES[b.resource].value) - (a.units * RESOURCES[a.resource].value))[0];
    if (rich) {
      rich.marked = true;
      addLog(state, `Derelict chart points to a rich vein: ${rich.name} marked.`);
    }
  }
}

/** Bank everything in the hold at the station. */
function bankCargo(state) {
  const value = cargoValue(state);
  if (value <= 0) return;
  const parts = Object.entries(state.ship.cargo)
    .filter(([, units]) => units > 0)
    .map(([resource, units]) => `${units} ${RESOURCES[resource].label}`);
  state.credits += value;
  state.bankedTotal += value;
  state.ship.cargo = {};
  state.ship.cargoUnits = 0;
  addLog(state, `Banked ${parts.join(', ')} — +${value} cr.`);
  state.events.push(EVENT_BANK);
}

/**
 * One fixed step of the expedition. `input` is { up, down, left, right, ping, target }
 * from input.js; `target` is a waypoint {x, y} or null. Returns nothing; the state is
 * mutated, and one-frame events land in state.events for the audio layer to play.
 */
export function stepWorld(state, input, dt) {
  const ship = state.ship;
  state.events.length = 0;
  state.time += dt;
  state.clock -= dt;
  if (state.clock <= 0) {
    state.clock = 0;
    state.over = { reason: 'clock' };
    return;
  }

  // --- thrust and drift ---
  let tx = 0;
  let ty = 0;
  if (input.left) tx -= 1;
  if (input.right) tx += 1;
  if (input.up) ty -= 1;
  if (input.down) ty += 1;
  const thrusting = (tx !== 0 || ty !== 0) && ship.fuel > 0;
  ship.thrusting = thrusting;
  if (thrusting) {
    const len = Math.hypot(tx, ty);
    ship.vx += (tx / len) * SHIP.thrust * dt;
    ship.vy += (ty / len) * SHIP.thrust * dt;
    ship.fuel = Math.max(0, ship.fuel - SHIP.thrustBurn * dt);
  }
  const damp = Math.exp(-SHIP.drag * dt);
  ship.vx *= damp;
  ship.vy *= damp;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP.maxSpeed) {
    ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
    ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
  }
  if (speed > 12) ship.angle = Math.atan2(ship.vy, ship.vx);

  // --- gas giant gravity and skimming ---
  for (const site of state.world.sites) {
    if (site.kind !== 'gas' || !site.revealed) continue;
    const d = dist(ship.x, ship.y, site.x, site.y);
    if (d < site.radius * 3 && d > 1) {
      const pull = 55 * (1 - d / (site.radius * 3));
      ship.vx += ((site.x - ship.x) / d) * pull * dt;
      ship.vy += ((site.y - ship.y) / d) * pull * dt;
    }
    if (d < site.radius * 1.6 && ship.fuel < SHIP.fuelMax) {
      ship.fuel = Math.min(SHIP.fuelMax, ship.fuel + 12 * dt);
      // Deterministic buffeting (a function of time, not Math.random) so a
      // staged screenshot always plays the same way.
      ship.vx += Math.sin(state.time * 13.7 + site.id) * 14 * dt;
      ship.vy += Math.cos(state.time * 11.3 + site.id) * 14 * dt;
    }
  }

  ship.x = clamp(ship.x + ship.vx * dt, 20, WORLD.width - 20);
  ship.y = clamp(ship.y + ship.vy * dt, 20, WORLD.height - 20);
  if (ship.x === 20 || ship.x === WORLD.width - 20) ship.vx *= -0.4;
  if (ship.y === 20 || ship.y === WORLD.height - 20) ship.vy *= -0.4;

  // --- docking: refuel and bank at Beaconhome ---
  const stationDist = dist(ship.x, ship.y, STATION.x, STATION.y);
  const wasDocked = ship.docked;
  ship.docked = stationDist < STATION.radius + SHIP.dockRadius && speed < 80;
  if (ship.docked) {
    if (!wasDocked) state.events.push(EVENT_DOCK);
    ship.fuel = Math.min(SHIP.fuelMax, ship.fuel + SHIP.refuelRate * dt);
    ship.vx *= Math.exp(-2.5 * dt);
    ship.vy *= Math.exp(-2.5 * dt);
    bankCargo(state);
  }

  // --- deep ping: point at the nearest hidden site for a few seconds ---
  state.ping.cooldown = Math.max(0, state.ping.cooldown - dt);
  if (input.ping && state.ping.cooldown <= 0 && ship.fuel >= SHIP.pingCost) {
    const hidden = state.world.sites.filter((s) => s.hidden && !s.revealed);
    ship.fuel -= SHIP.pingCost;
    state.ping.cooldown = SHIP.pingCooldown;
    state.events.push(EVENT_PING);
    if (hidden.length > 0) {
      hidden.sort((a, b) => dist(a.x, a.y, ship.x, ship.y) - dist(b.x, b.y, ship.x, ship.y));
      const near = hidden[0];
      state.ping.revealUntil = state.time + SHIP.pingRevealSeconds;
      state.ping.bearing = Math.atan2(near.y - ship.y, near.x - ship.x);
      state.ping.distance = Math.round(dist(ship.x, ship.y, near.x, near.y));
      addLog(state, 'Deep ping: something is out there — follow the bearing.');
    } else {
      addLog(state, 'Deep ping: no hidden signal. The chart is complete.');
    }
  }

  // --- scanning: hold near an uncharted site and the channel fills ---
  let nearest = null;
  let nearestD = Infinity;
  for (const site of state.world.sites) {
    if (site.charted || !site.revealed) continue;
    const d = dist(ship.x, ship.y, site.x, site.y) - site.radius;
    if (d < SHIP.scanRange && d < nearestD) {
      nearest = site;
      nearestD = d;
    }
  }
  if (nearest) {
    if (!state.scan || state.scan.site !== nearest) state.scan = { site: nearest, progress: 0 };
    state.scan.progress += dt / SHIP.scanSeconds;
    if (state.scan.progress >= 1) {
      completeScan(state, nearest);
      state.scan = null;
    }
  } else if (state.scan) {
    state.scan.progress = Math.max(0, state.scan.progress - dt * 2);
    if (state.scan.progress === 0) state.scan = null;
  }

  // --- asteroids: drift, and hurt when they hit ---
  for (const rock of state.world.asteroids) {
    rock.x += rock.vx * dt;
    rock.y += rock.vy * dt;
    rock.rot += rock.spin * dt;
    if (rock.x < 0 || rock.x > WORLD.width) rock.vx *= -1;
    if (rock.y < 0 || rock.y > WORLD.height) rock.vy *= -1;
    const d = dist(ship.x, ship.y, rock.x, rock.y);
    if (d < rock.radius + SHIP.radius && state.time > state.invulnerableUntil) {
      ship.hull = Math.max(0, ship.hull - ASTEROID.damage);
      state.invulnerableUntil = state.time + 1;
      const push = Math.atan2(ship.y - rock.y, ship.x - rock.x);
      ship.vx += Math.cos(push) * 160;
      ship.vy += Math.sin(push) * 160;
      rock.vx -= Math.cos(push) * 30;
      rock.vy -= Math.sin(push) * 30;
      addLog(state, `Hull hit by an asteroid — ${ASTEROID.damage} damage.`);
      state.events.push(EVENT_DAMAGE);
    }
  }

  // --- solar flares: drain the hull inside them ---
  for (const flare of state.world.flares) {
    const d = dist(ship.x, ship.y, flare.x, flare.y);
    if (d < flare.radius) {
      ship.hull = Math.max(0, ship.hull - FLARE_DRAIN * dt);
      if (Math.floor(state.time * 2) !== Math.floor((state.time - dt) * 2)) {
        state.events.push(EVENT_ALARM);
      }
    }
  }
  if (ship.hull <= 0) {
    state.over = { reason: 'hull' };
    return;
  }

  // --- out of fuel far from help: the tug tows you home, for a fee ---
  if (ship.fuel <= 0 && speed < 8) {
    state.rescueTimer += dt;
    if (state.rescueTimer > 3) {
      const fee = Math.min(SHIP.rescueCost, state.credits);
      state.credits -= fee;
      state.rescued += 1;
      ship.x = STATION.x + 120;
      ship.y = STATION.y + 40;
      ship.vx = 0;
      ship.vy = 0;
      ship.fuel = SHIP.rescueFuel;
      state.rescueTimer = 0;
      addLog(state, `Out of fuel — the tug towed you to Beaconhome (−${fee} cr).`);
      state.events.push(EVENT_RESCUE);
    }
  } else {
    state.rescueTimer = 0;
  }

  if (state.banner && state.time > state.banner.until) state.banner = null;
}
