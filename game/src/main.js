// Boot and the one loop: input events are drained every frame, the game advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between four screens: title, play, paused and
// game over. ?seed=N fixes the Reach; ?shot=play|scan|start|end (with &seed=N) stages
// that screenshot scene instead of starting a live game, and sets window.__shotReady
// when the frame is painted.
import { DEFAULT_SEED, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, STEP, WORLD } from './config.js';
import { bindInput, consumeClick, consumeMute, consumePause, consumeStart, createInput, readStepInput } from './input.js';
import { render } from './render.js';
import { createState, generateWorld, stepWorld } from './world.js';
import { stageShot } from './shots.js';
import {
  isMuted, playAlarm, playBank, playClick, playDamage, playDiscovery, playDock,
  playPing, setMuted, startThrust, stopThrust,
} from './audio.js';
import { EVENT_ALARM, EVENT_BANK, EVENT_DAMAGE, EVENT_DOCK, EVENT_PING, EVENT_RESCUE, EVENT_SCAN_DONE } from './world.js';
import { dist } from './random.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') ?? DEFAULT_SEED) || DEFAULT_SEED;
const shotName = params.get('shot');

const world = generateWorld(seed);
const input = createInput();
bindInput(input, canvas);

let state;
let shotStaged = false;
if (shotName) {
  const staged = stageShot(shotName, world);
  state = staged.state;
  state.screen = staged.screen;
  shotStaged = true;
} else {
  state = createState(world);
}

function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}

window.addEventListener('resize', resize);
resize();

/** Camera: follow the skiff, clamped so the view never leaves the Reach. */
function camera() {
  const w = canvas.width;
  const h = canvas.height;
  const camX = Math.max(0, Math.min(WORLD.width - w, state.ship.x - w / 2));
  const camY = Math.max(0, Math.min(WORLD.height - h, state.ship.y - h / 2));
  return { camX, camY };
}

/** Play the one-frame events the world step raised. */
function playEvents(events) {
  for (const event of events) {
    if (event === EVENT_SCAN_DONE) playDiscovery();
    else if (event === EVENT_DOCK) playDock();
    else if (event === EVENT_BANK) playBank();
    else if (event === EVENT_DAMAGE) playDamage();
    else if (event === EVENT_ALARM) playAlarm();
    else if (event === EVENT_PING) playPing();
    else if (event === EVENT_RESCUE) playDiscovery();
  }
}

function updateMouseWorld() {
  const { camX, camY } = camera();
  input.mouse.worldX = input.mouse.x + camX;
  input.mouse.worldY = input.mouse.y + camY;
}

function handleClick() {
  const clicked = consumeClick(input);
  if (!clicked || state.screen !== SCREEN_PLAY) return;
  playClick();
  // A click on a site targets it; anywhere else sets a waypoint.
  let best = null;
  let bestD = Infinity;
  for (const site of state.world.sites) {
    if (!site.revealed) continue;
    const d = dist(clicked.x, clicked.y, site.x, site.y);
    if (d < site.radius + 24 && d < bestD) {
      best = site;
      bestD = d;
    }
  }
  if (best) {
    state.targetSite = best.id;
    state.waypoint = null;
  } else {
    state.targetSite = null;
    state.waypoint = { x: clicked.x, y: clicked.y };
  }
}

let last = performance.now();
let accumulator = 0;

function frame(now) {
  const elapsed = Math.min(0.25, (now - last) / 1000);
  last = now;
  updateMouseWorld();
  if (consumeMute(input)) setMuted(!isMuted());
  handleClick();

  if (state.screen === SCREEN_TITLE) {
    if (consumeStart(input)) {
      input.pingQueued = false; // the Space that launched must not also fire a ping
      state.screen = SCREEN_PLAY;
      playClick();
    }
  } else if (state.screen === SCREEN_PLAY) {
    if (consumePause(input)) {
      state.screen = SCREEN_PAUSED;
      stopThrust();
    } else {
      accumulator += elapsed;
      while (accumulator >= STEP) {
        accumulator -= STEP;
        stepWorld(state, readStepInput(input), STEP);
        playEvents(state.events);
        if (state.over) {
          state.screen = SCREEN_OVER;
          stopThrust();
          break;
        }
      }
      if (state.ship.thrusting) startThrust();
      else stopThrust();
    }
  } else if (state.screen === SCREEN_PAUSED) {
    if (consumePause(input)) state.screen = SCREEN_PLAY;
  } else if (state.screen === SCREEN_OVER) {
    if (consumeStart(input)) {
      input.pingQueued = false;
      const fresh = createState(state.world);
      fresh.screen = SCREEN_PLAY;
      state = fresh;
      playClick();
    }
  }

  const { camX, camY } = camera();
  render(ctx, state, { width: canvas.width, height: canvas.height, camX, camY });
  if (shotStaged) window.__shotReady = true;
  requestAnimationFrame(frame);
}

// A handle for the play-test: the live state, the world and a way to restart.
window.__farlight = {
  get state() { return state; },
  get world() { return world; },
  restart() {
    const fresh = createState(world);
    fresh.screen = SCREEN_PLAY;
    state = fresh;
  },
};

requestAnimationFrame(frame);
