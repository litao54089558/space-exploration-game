// The screenshot scenes behind ?shot=play|scan|start|end. Each one plays the real rules
// forward from a fresh expedition for a fixed time, steered by a simple autopilot (fly
// to the nearest uncharted site, hold still to scan, head home to refuel and bank when
// the tank runs low), so every frame is what a real game looks like and the same seed
// always gives the same frame. Nothing here reads the wall clock.
import { SHIP, STATION, STEP } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './config.js';
import { createState, stepWorld } from './world.js';
import { clamp, dist } from './random.js';

const TITLE_SECONDS = 5;

/** Steer toward `tx, ty`, braking when the velocity points the wrong way. */
function steerToward(state, tx, ty) {
  const ship = state.ship;
  const dx = tx - ship.x;
  const dy = ty - ship.y;
  const d = Math.hypot(dx, dy);
  if (d < 30) return { up: false, down: false, left: false, right: false, ping: false };
  const wantX = dx / d;
  const wantY = dy / d;
  // Thrust along the wanted direction, plus a counter-thrust when moving too fast past it.
  const vx = ship.vx;
  const vy = ship.vy;
  const along = vx * wantX + vy * wantY;
  const brake = along > 260 ? 0.6 : 0;
  const ax = wantX - (vx / Math.max(1, Math.hypot(vx, vy))) * brake;
  const ay = wantY - (vy / Math.max(1, Math.hypot(vx, vy))) * brake;
  return {
    up: ay < -0.25,
    down: ay > 0.25,
    left: ax < -0.25,
    right: ax > 0.25,
    ping: false,
  };
}

function nearestUncharted(state) {
  let best = null;
  let bestD = Infinity;
  for (const site of state.world.sites) {
    if (site.charted || !site.revealed) continue;
    const d = dist(state.ship.x, state.ship.y, site.x, site.y);
    if (d < bestD) {
      best = site;
      bestD = d;
    }
  }
  return best;
}

/** The autopilot's input for one step: scan when in range, else fly, else go home.
 * It turns for home early (fuel under 45, or a full hold): 25 fuel does not cover the
 * flight back from the far sites, and the tug's rescue fee eats the profit. */
function autopilot(state) {
  const ship = state.ship;
  if (state.scan) return { up: false, down: false, left: false, right: false, ping: false };
  if (ship.fuel < 45 || ship.cargoUnits >= SHIP.cargoMax) {
    const dStation = dist(ship.x, ship.y, STATION.x, STATION.y);
    if (dStation < STATION.radius + SHIP.dockRadius + 40) {
      return { up: false, down: false, left: false, right: false, ping: false };
    }
    return steerToward(state, STATION.x, STATION.y);
  }
  if (ship.docked && ship.fuel < 85) {
    return { up: false, down: false, left: false, right: false, ping: false };
  }
  const site = nearestUncharted(state);
  if (!site) return steerToward(state, STATION.x, STATION.y);
  return steerToward(state, site.x, site.y);
}

/** Advance only the asteroids (the title scene's ambient drift, clock untouched). */
function ambient(state, seconds) {
  for (let i = 0; i < seconds / STEP; i += 1) {
    state.time += STEP;
    for (const rock of state.world.asteroids) {
      rock.x = clamp(rock.x + rock.vx * STEP, 0, 4400);
      rock.y = clamp(rock.y + rock.vy * STEP, 0, 3200);
      rock.rot += rock.spin * STEP;
    }
  }
}

/**
 * Set the world to the named scene and return the screen to draw over it.
 * play: ~28 s of real play, frozen mid-flight near a site.
 * scan: play until a scan completes, frozen on the discovery banner.
 * start: title over a slowly drifting Reach.
 * end: a whole expedition, frozen on the summary.
 */
export function stageShot(name, world) {
  const state = createState(world);
  if (name !== 'play' && name !== 'scan' && name !== 'end') {
    ambient(state, TITLE_SECONDS);
    state.screen = SCREEN_TITLE;
    return { screen: SCREEN_TITLE, state };
  }
  state.screen = SCREEN_PLAY;
  if (name === 'end') {
    for (let i = 0; i < 360 / STEP && !state.over; i += 1) {
      stepWorld(state, autopilot(state), STEP);
    }
    state.screen = SCREEN_OVER;
    return { screen: SCREEN_OVER, state };
  }
  if (name === 'scan') {
    const before = state.chartedCount;
    for (let i = 0; i < 240 / STEP; i += 1) {
      stepWorld(state, autopilot(state), STEP);
      if (state.chartedCount > before) break;
      if (state.over) break;
    }
    // Drift in place (no input) for a few frames so the banner is up and the scanned
    // planet is still in frame; flying on would leave it behind at the frame's edge.
    // Kill the skiff's velocity first: it was steering at full speed when the scan
    // finished, and 0.8 s of drift would carry it ~240 px away from the planet.
    state.ship.vx = 0;
    state.ship.vy = 0;
    const idle = { up: false, down: false, left: false, right: false, ping: false };
    for (let i = 0; i < 0.8 / STEP; i += 1) stepWorld(state, idle, STEP);
    return { screen: state.over ? SCREEN_OVER : SCREEN_PLAY, state };
  }
  // Freeze mid-scan of a later site, so the cover shows the skiff beside a planet with
  // the scan ring filling, the log already holding finds, and fuel in the tank.
  for (let i = 0; i < 30 / STEP && !state.over; i += 1) {
    stepWorld(state, autopilot(state), STEP);
    if (state.chartedCount >= 1 && state.scan && state.scan.progress > 0.25) break;
  }
  return { screen: state.over ? SCREEN_OVER : SCREEN_PLAY, state };
}
