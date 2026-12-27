// All music and sound effects are made here with the browser's own sound engine. No audio files.
// Every tune below was written for this game.

let ac = null, master = null, musicBus = null, noiseBuf = null;
let muted = false, wantMusic = false, timer = null, nextT = 0, step = 0, inten = 0, bpm = 104;

const DEFAULT_THEME = { tune: 'sun', transpose: 0, bpmStart: 104, bpmEnd: 184, drive: 0, wave: 'square' };
let theme = DEFAULT_THEME;

const hz = m => 440 * 2 ** ((m - 69) / 12);

// Four-bar tunes, 16 steps a bar, over the same four bass notes. 0 is a rest.
const TUNES = {
  sun: [
    69, 0, 72, 0, 74, 0, 72, 69, 76, 0, 74, 0, 72, 0, 69, 0,
    67, 0, 69, 0, 72, 0, 69, 67, 64, 0, 67, 0, 69, 0, 0, 0,
    77, 0, 76, 0, 74, 0, 72, 74, 76, 0, 79, 0, 76, 0, 74, 0,
    72, 0, 74, 0, 76, 0, 74, 72, 69, 0, 0, 69, 69, 0, 0, 0
  ],
  jungle: [
    69, 0, 0, 72, 0, 74, 0, 0, 76, 0, 74, 72, 0, 69, 0, 0,
    67, 0, 0, 71, 0, 74, 0, 0, 74, 0, 71, 69, 0, 67, 0, 0,
    69, 0, 0, 72, 0, 74, 0, 0, 77, 0, 79, 0, 81, 0, 79, 77,
    76, 0, 74, 0, 76, 80, 0, 0, 76, 0, 0, 0, 71, 74, 71, 0
  ],
  ice: [
    81, 0, 0, 0, 76, 0, 0, 0, 79, 0, 0, 0, 76, 0, 72, 0,
    79, 0, 0, 0, 74, 0, 0, 0, 83, 0, 0, 0, 79, 0, 0, 0,
    81, 0, 0, 0, 84, 0, 0, 0, 77, 0, 81, 0, 84, 0, 0, 0,
    80, 0, 76, 0, 83, 0, 80, 0, 76, 0, 0, 0, 71, 0, 0, 0
  ],
  volcano: [
    69, 69, 0, 69, 72, 0, 69, 0, 74, 0, 72, 0, 69, 0, 75, 74,
    67, 67, 0, 67, 71, 0, 67, 0, 74, 0, 71, 0, 67, 0, 70, 69,
    65, 65, 0, 65, 69, 0, 65, 0, 72, 0, 69, 0, 65, 0, 68, 67,
    64, 64, 0, 64, 68, 0, 71, 0, 76, 0, 74, 0, 71, 0, 68, 0
  ],
  sunken: [
    69, 72, 76, 72, 69, 72, 76, 81, 79, 76, 72, 76, 79, 76, 72, 69,
    67, 71, 74, 71, 67, 71, 74, 79, 83, 79, 74, 71, 79, 74, 71, 67,
    65, 69, 72, 69, 65, 69, 72, 77, 81, 77, 72, 69, 77, 72, 69, 65,
    64, 68, 71, 68, 64, 68, 71, 76, 80, 76, 71, 76, 80, 76, 71, 68
  ]
};
const BASS_ROOTS = [45, 43, 41, 40];
const BASS_PATTERN = [0, -1, -1, 0, -1, -1, 7, -1, 0, -1, -1, 0, -1, 7, 0, -1];
const CHORDS = [[0, 3, 7], [0, 4, 7], [0, 4, 7], [0, 4, 7]];

// Browsers block sound until the first tap or key press, so this is called from those.
export function unlock() {
  if (!ac) {
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      master = ac.createGain(); master.gain.value = muted ? 0 : 0.9; master.connect(ac.destination);
      musicBus = ac.createGain(); musicBus.gain.value = 0.55; musicBus.connect(master);
      noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { ac = null; return; }
  }
  if (ac.state === 'suspended') ac.resume();
  if (wantMusic && !timer) startMusic();
}

export function setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : 0.9; }

// Each temple brings its own tune, key, speed and drive.
export function setTheme(m) {
  theme = Object.assign({}, DEFAULT_THEME, m || {});
  if (!TUNES[theme.tune]) theme.tune = 'sun';
  setIntensity(inten);
}

// 0 at the start of the clock, 1 at the end. The music speeds up and fills out.
export function setIntensity(f) {
  inten = Math.max(0, Math.min(1, f));
  bpm = theme.bpmStart + (theme.bpmEnd - theme.bpmStart) * inten;
}

function tone(freq, t, dur, type, vol, dest, slideTo) {
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(dest || master);
  o.start(t); o.stop(t + dur + 0.03);
}
function noise(t, dur, vol, dest, cutoff) {
  const s = ac.createBufferSource(), g = ac.createGain(), f = ac.createBiquadFilter();
  s.buffer = noiseBuf; s.loop = true;
  f.type = cutoff ? 'lowpass' : 'highpass'; f.frequency.value = cutoff || 6000;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(dest || master);
  s.start(t); s.stop(t + dur + 0.03);
}

function playStep(i, t) {
  const sixteenth = 60 / bpm / 4, tr = theme.transpose, bar = i >> 4;
  const drive = theme.drive + inten * 2.5;           // more layers as the temple and the clock heat up
  const lead = TUNES[theme.tune][i];
  if (lead) tone(hz(lead + tr), t, sixteenth * 1.8, theme.wave, theme.wave === 'triangle' ? 0.16 : theme.wave === 'sawtooth' ? 0.05 : 0.07, musicBus);
  const b = BASS_PATTERN[i % 16];
  if (b >= 0) tone(hz(BASS_ROOTS[bar] + b + tr), t, sixteenth * 1.5, 'triangle', 0.22, musicBus);
  if (i % 8 === 0 || (drive >= 4 && i % 8 === 6)) tone(120, t, 0.12, 'sine', 0.3, musicBus, 40);      // kick
  if (drive >= 1 && i % 8 === 4) noise(t, 0.09, 0.09, musicBus, 2600);                                  // snare
  if (i % 4 === 2 || (drive >= 2 && i % 2 === 1)) noise(t, 0.04, 0.05, musicBus);                      // hat
  if (drive >= 3 && i % 2 === 0) tone(hz(BASS_ROOTS[bar] + 24 + CHORDS[bar][(i >> 1) % 3] + tr), t, sixteenth, 'square', 0.028, musicBus);
}
function tick() {
  if (!ac) return;
  while (nextT < ac.currentTime + 0.12) {
    playStep(step, nextT);
    nextT += 60 / bpm / 4;
    step = (step + 1) % 64;
  }
}
function startMusic() { nextT = ac.currentTime + 0.05; timer = setInterval(tick, 25); }

export function music(on) {
  wantMusic = on;
  if (on && ac && !timer) startMusic();
  if (!on && timer) { clearInterval(timer); timer = null; }
}

export function sfx(name) {
  if (!ac || muted) return;
  const t = ac.currentTime;
  switch (name) {
    case 'tile':   tone(520, t, 0.05, 'square', 0.06); break;
    case 'pick':   tone(700, t, 0.05, 'square', 0.06); tone(1050, t + 0.05, 0.06, 'square', 0.05); break;
    case 'ok':     tone(660, t, 0.08, 'square', 0.09); tone(990, t + 0.08, 0.12, 'square', 0.09); break;
    case 'wrong':  tone(170, t, 0.25, 'sawtooth', 0.12, null, 110); break;
    case 'hint':   tone(880, t, 0.1, 'triangle', 0.15); tone(660, t + 0.1, 0.18, 'triangle', 0.15); break;
    case 'free':   [988, 1319, 1976].forEach((f, i) => tone(f, t + i * 0.06, 0.12, 'triangle', 0.16)); break;
    case 'clear':  [523, 659, 784, 1047].forEach((f, i) => tone(f, t + i * 0.09, 0.16, 'square', 0.1)); break;
    case 'door':   noise(t, 0.6, 0.22, null, 240); tone(70, t, 0.55, 'triangle', 0.2, null, 130); break;
    case 'grab':   [784, 988, 1175, 1568, 1976].forEach((f, i) => tone(f, t + i * 0.06, 0.14, 'square', 0.09)); noise(t + 0.4, 1.0, 0.25, null, 300); break;
    case 'jump':   tone(300, t, 0.14, 'square', 0.08, null, 640); break;
    case 'hit':    noise(t, 0.3, 0.3, null, 900); tone(140, t, 0.3, 'square', 0.12, null, 60); break;
    case 'go':     tone(880, t, 0.25, 'square', 0.1); break;
    case 'rumble': noise(t, 0.9, 0.4, null, 170); tone(55, t, 0.8, 'sawtooth', 0.07, null, 38); break;
    case 'heart':  tone(72, t, 0.1, 'sine', 0.55, null, 46); tone(62, t + 0.2, 0.12, 'sine', 0.45, null, 40); break;
    case 'alarm':  tone(1320, t, 0.08, 'square', 0.07); tone(1320, t + 0.14, 0.08, 'square', 0.07); break;
    case 'monkey': [0, 0.09, 0.18].forEach(d => tone(900, t + d, 0.07, 'square', 0.08, null, 1500)); break;
    case 'back':   tone(500, t, 0.12, 'square', 0.08, null, 950); break;
    case 'bubble': tone(380, t, 0.14, 'sine', 0.25, null, 1300); break;
    case 'sizzle': noise(t, 0.4, 0.22); tone(220, t, 0.25, 'sawtooth', 0.1, null, 90); break;
    case 'win':    [523, 523, 523, 659, 784, 659, 784, 1047].forEach((f, i) => tone(f, t + i * 0.13, 0.22, 'square', 0.1)); break;
    case 'lose':   noise(t, 2.2, 0.5, null, 260); tone(110, t, 1.6, 'sawtooth', 0.12, null, 36); break;
  }
}
