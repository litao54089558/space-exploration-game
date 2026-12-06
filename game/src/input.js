// Keyboard and mouse input for Farlight Survey.
// Keys drive the skiff; the mouse sets a waypoint or targets a site on the chart.
// The module keeps no game state: it only reports what is held and what was pressed.
const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
};

export function createInput() {
  return {
    up: false, down: false, left: false, right: false,
    pingQueued: false, // Space pressed since last drain (deep ping)
    startQueued: false, // Space or Enter pressed since last drain (start / restart)
    pauseQueued: false, // P pressed since last drain
    muteQueued: false, // M pressed since last drain
    mouse: { x: 0, y: 0, worldX: 0, worldY: 0, clicked: false, clickedWorld: null },
  };
}

/** Wire the listeners onto `canvas`. Call once at boot. */
export function bindInput(input, canvas) {
  window.addEventListener('keydown', (event) => {
    const dir = KEYMAP[event.code];
    if (dir) {
      input[dir] = true;
      event.preventDefault();
      return;
    }
    if (event.code === 'Space') {
      input.pingQueued = true;
      input.startQueued = true;
      event.preventDefault();
    } else if (event.code === 'Enter') {
      input.startQueued = true;
    } else if (event.code === 'KeyP') {
      input.pauseQueued = true;
    } else if (event.code === 'KeyM') {
      input.muteQueued = true;
    }
  });
  window.addEventListener('keyup', (event) => {
    const dir = KEYMAP[event.code];
    if (dir) input[dir] = false;
  });
  window.addEventListener('blur', () => {
    input.up = false;
    input.down = false;
    input.left = false;
    input.right = false;
  });
  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouse.x = event.clientX - rect.left;
    input.mouse.y = event.clientY - rect.top;
  });
  canvas.addEventListener('click', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouse.x = event.clientX - rect.left;
    input.mouse.y = event.clientY - rect.top;
    input.mouse.clicked = true;
    input.mouse.clickedWorld = { x: input.mouse.worldX, y: input.mouse.worldY };
  });
}

/**
 * The one-frame input the world step reads. Queued presses are drained here, so a
 * press is never read twice.
 */
export function readStepInput(input) {
  const out = {
    up: input.up, down: input.down, left: input.left, right: input.right,
    ping: input.pingQueued,
  };
  input.pingQueued = false;
  return out;
}

/** True once if Space/Enter was pressed since the last call. */
export function consumeStart(input) {
  const v = input.startQueued;
  input.startQueued = false;
  return v;
}

/** True once if P was pressed since the last call. */
export function consumePause(input) {
  const v = input.pauseQueued;
  input.pauseQueued = false;
  return v;
}

/** True once if M was pressed since the last call. */
export function consumeMute(input) {
  const v = input.muteQueued;
  input.muteQueued = false;
  return v;
}

/** True once if the mouse was clicked since the last call, with world coordinates. */
export function consumeClick(input) {
  if (!input.mouse.clicked) return null;
  input.mouse.clicked = false;
  return input.mouse.clickedWorld;
}
