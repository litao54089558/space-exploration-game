// Farlight Survey's sounds: every bleep is synthesized with WebAudio, so the game
// ships no sound files and loads nothing over the network. Created lazily on the first
// user gesture, since browsers block audio before one.
let audioCtx = null;
let muted = false;
let thrustNodes = null;

export function setMuted(value) {
  muted = value;
  if (muted) stopThrust();
}

export function isMuted() {
  return muted;
}

function ctx() {
  if (!audioCtx) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      audioCtx = new AC();
    } catch {
      audioCtx = null;
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

function tone(freq, seconds, type, gainValue, slideTo) {
  const ac = ctx();
  if (!ac || muted) return;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ac.currentTime);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + seconds);
  gain.gain.setValueAtTime(gainValue, ac.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + seconds);
  osc.connect(gain);
  gain.connect(ac.destination);
  osc.start();
  osc.stop(ac.currentTime + seconds);
}

/** Two-note discovery chime: the sound of a find landing. */
export function playDiscovery() {
  tone(660, 0.14, 'sine', 0.12);
  setTimeout(() => tone(990, 0.22, 'sine', 0.12), 110);
}

/** Short scan ping. */
export function playPing() {
  tone(1200, 0.1, 'sine', 0.08, 700);
}

/** Docking clunk plus a warm note. */
export function playDock() {
  tone(180, 0.12, 'triangle', 0.12, 120);
  setTimeout(() => tone(520, 0.16, 'sine', 0.09), 100);
}

/** Cash-register-ish two notes when cargo banks. */
export function playBank() {
  tone(880, 0.1, 'triangle', 0.1);
  setTimeout(() => tone(1318, 0.18, 'triangle', 0.1), 90);
}

/** Dull thud for an asteroid hit. */
export function playDamage() {
  tone(90, 0.25, 'sawtooth', 0.14, 55);
}

/** Rising alarm while inside a flare. */
export function playAlarm() {
  tone(440, 0.16, 'square', 0.05, 660);
}

/** UI click. */
export function playClick() {
  tone(700, 0.06, 'sine', 0.07);
}

/** A soft filtered-noise thrust hum while the engine burns. */
export function startThrust() {
  const ac = ctx();
  if (!ac || muted || thrustNodes) return;
  const buffer = ac.createBuffer(1, ac.sampleRate * 1, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  const source = ac.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 320;
  const gain = ac.createGain();
  gain.gain.value = 0.045;
  source.connect(filter);
  filter.connect(gain);
  gain.connect(ac.destination);
  source.start();
  thrustNodes = { source, gain };
}

export function stopThrust() {
  if (!thrustNodes) return;
  try {
    thrustNodes.source.stop();
  } catch {
    // Already stopped.
  }
  thrustNodes = null;
}
