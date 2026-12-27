// Just in Tomb: the run itself. Menus, clock, rooms, steering, twists, win and lose.
import { CONFIG } from '../data/config.js';
import { buildRun } from './gen.js';
import { hashSeed } from './rng.js';
import { mountMath, mountFindit, mountRiddle } from './puzzleui.js';
import { Runner, Dodge } from './action.js';
import { drawRoom, drawCaveIn, drawCollapse, drawVent, drawBubble, drawMonkey, setTemple, PED_STOP, DOOR_X, W, H, FLOOR_Y } from './scene.js';
import { drawHero, setHeroLook, HERO } from './sprites.js';
import * as audio from './audio.js';
import { store } from './store.js';

const $ = id => document.getElementById(id);
const app = $('app'), canvas = $('scene'), ctx = canvas.getContext('2d');
const panel = $('panel'), overlay = $('overlay'), toastEl = $('toast'), clockEl = $('clock'), roomLabel = $('roomLabel');
const params = new URLSearchParams(location.search);
const DEBUG = params.has('debug');
const T = CONFIG.twists;

const LOCK_NAMES = { math: 'NUMBER LOCK', findit: 'EYE LOCK', riddle: 'RIDDLE LOCK' };
const MOUNT = { math: mountMath, findit: mountFindit, riddle: mountRiddle };
const RUNNING = ['walk', 'puzzle', 'action'];                 // the clock only runs in these
const IN_RUN = ['walk', 'puzzle', 'cleared', 'ready', 'action'];
const WALK_TIPS = {
  none: 'Tap where to walk, or use ← →. Head for the stone tablet.',
  monkey: 'Tap where to walk, or use ← →. Watch out for the monkey!',
  ice: 'Slippery! You slide a little. Stop at the stone tablet.',
  vents: 'Wait for the lava jet to drop, then go for the stone tablet!',
  swim: 'Swim to the stone tablet. Catch the air bubble for extra time!'
};

let DATA = null;       // { riddles, temples }
const g = { state: 'boot', paused: false, room: null, rooms: [], hero: { x: 8, v: 0, target: null, facing: 1, moving: false },
  timeLeft: CONFIG.clockSeconds, clock: CONFIG.clockSeconds, timer: 0, doorOpen: 0, ui: null, act: null, seed: 0, toastT: 0,
  mode: 'temple', diff: CONFIG.defaultDifficulty, temple: null, twist: 'none', pal: null, monkey: null, monkeyTimer: 0, tremor: 0 };
const keys = { left: false, right: false };
const inp = { jump: false, pad: 0 };
let usedParamSeed = false;
let pick = null;       // { explorer, difficulty, temple } as last chosen on this device

const fmt = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------------------------------------------------------------- saved choices and settings
const sysReduce = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
function reduce() { const m = store.get('motion', 'auto'); return m === 'on' || (m === 'auto' && sysReduce.matches); }
function applyMotion() { document.body.classList.toggle('reduce', reduce()); }

function loadPick() {
  const p = store.get('pick', {}) || {};
  pick = {
    explorer: CONFIG.explorers.some(e => e.id === p.explorer) ? p.explorer : CONFIG.explorers[0].id,
    difficulty: CONFIG.difficulties.some(d => d.id === p.difficulty) ? p.difficulty : CONFIG.defaultDifficulty,
    temple: DATA.temples.some(t => t.id === p.temple) ? p.temple : DATA.temples[0].id
  };
  if (!unlocked(templeIndex(pick.temple))) pick.temple = DATA.temples[0].id;
}
const savePick = () => store.set('pick', pick);
const templeIndex = id => Math.max(0, DATA.temples.findIndex(t => t.id === id));
const diffName = id => (CONFIG.difficulties.find(d => d.id === id) || {}).name || id;
const diffWord = id => { const n = diffName(id); return n[0] + n.slice(1).toLowerCase(); };   // "Medium" for sentences
const explorerOf = id => CONFIG.explorers.find(e => e.id === id) || CONFIG.explorers[0];
// A temple opens once the one before it has been escaped (on any difficulty).
function unlocked(i) { return i <= 0 || (DEBUG && params.has('unlock')) || store.get('cleared', []).includes(DATA.temples[i - 1].id); }

// ---- the daily mini temple
const two = n => String(n).padStart(2, '0');
const dayString = d => d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate());
function today() { return (DEBUG && params.get('date')) || dayString(new Date()); }    // changes at local midnight
function dayBefore(day) { const [y, m, d] = day.split('-').map(Number); return dayString(new Date(y, m - 1, d - 1)); }
function dailyInfo() {
  const d = store.get('daily', {}) || {}, day = today();
  const alive = d.lastWin === day || d.lastWin === dayBefore(day);
  return { day, played: d.day === day, result: d.day === day ? d.result : null, streak: alive ? d.streak || 0 : 0, best: d.best || 0 };
}

// ---------------------------------------------------------------- small helpers
function toast(text, seconds) { toastEl.textContent = text; g.toastT = seconds || 0; }
function showOverlay(html) { overlay.innerHTML = html; overlay.hidden = false; overlay.scrollTop = 0; const b = overlay.querySelector('.btn.big') || overlay.querySelector('.btn'); if (b) b.focus({ preventScroll: true }); }
function hideOverlay() { overlay.hidden = true; overlay.innerHTML = ''; }
function tip(text, big) { panel.innerHTML = ''; const d = document.createElement('div'); d.className = 'tip' + (big ? ' big' : ''); d.textContent = text; panel.append(d); }

function clockNote(text, good) {
  const p = document.createElement('span');
  p.className = 'pen' + (good ? ' good' : ''); p.textContent = text;
  $('clockWrap').append(p);
  clockEl.classList.add(good ? 'flashgood' : 'flash');
  setTimeout(() => { p.remove(); clockEl.classList.remove('flash', 'flashgood'); }, 900);
}
function penalty(seconds) { g.timeLeft -= seconds; clockNote('−' + seconds + 's'); }
function bonus(seconds) { g.timeLeft = Math.min(g.clock, g.timeLeft + seconds); clockNote('+' + seconds + 's', true); }

function fit() {
  const availW = Math.min(window.innerWidth, 1000), maxH = window.innerHeight * 0.4;
  let s = Math.min(availW / W, maxH / H);
  if (s >= 2) s = Math.floor(s);
  s = Math.min(s, 6);
  canvas.style.width = Math.round(W * s) + 'px';
  canvas.style.height = Math.round(H * s) + 'px';
}

function useTemple(t) { g.temple = t; g.pal = t.palette; setTemple(t); audio.setTheme(t.music); }

// ---------------------------------------------------------------- menus
function menuState() {
  g.state = 'title'; g.room = null; g.ui = null; g.act = null; g.paused = false; g.monkey = null;
  panel.style.visibility = 'visible';
  tip(''); toast('');
  roomLabel.textContent = 'JUST IN TOMB';
  g.clock = g.timeLeft = CONFIG.clockSeconds;
  app.classList.remove('danger');
  setHeroLook(pick.explorer);
  useTemple(DATA.temples[templeIndex(pick.temple)]);
  audio.setIntensity(0); audio.music(true);
}

function showTitle() {
  menuState();
  const d = dailyInfo();
  showOverlay(`<div class="card">
    <h1 class="logo">JUST IN<br>TOMB</h1>
    <p>Grab the golden frog. Get out before the temple falls down.</p>
    <button class="btn big" id="playBtn" type="button">PLAY</button><br>
    <button class="btn" id="dailyBtn" type="button">DAILY DASH${d.streak ? ' · STREAK ' + d.streak : ''}</button><br>
    <button class="btn" id="howBtn" type="button">HOW TO PLAY</button>
    <button class="btn" id="setBtn" type="button">SETTINGS</button>
  </div>`);
  $('playBtn').onclick = () => { audio.unlock(); audio.sfx('pick'); showPick('temple'); };
  $('dailyBtn').onclick = () => { audio.unlock(); audio.sfx('pick'); showPick('daily'); };
  $('howBtn').onclick = () => { audio.unlock(); showHowto(showTitle); };
  $('setBtn').onclick = () => { audio.unlock(); showSettings(showTitle); };
}

// Pick an explorer and a difficulty, then a temple (or today's Daily Dash).
function showPick(mode) {
  menuState();
  const daily = mode === 'daily';
  let ti = templeIndex(pick.temple);
  showOverlay(`<div class="card wide">
    <h2 class="headline win sm">${daily ? 'DAILY DASH' : 'PICK YOUR EXPLORER'}</h2>
    ${daily ? '<p id="dailyNote"></p>' : ''}
    <div class="xgrid" id="xgrid" role="radiogroup" aria-label="Explorer"></div>
    <div class="seg" id="seg" role="radiogroup" aria-label="How hard"></div>
    <p class="small" id="diffNote"></p>
    ${daily ? '' : `<div class="trow">
      <button class="btn iconbtn" id="tPrev" type="button" aria-label="Previous temple">◀</button>
      <div id="tInfo" aria-live="polite"></div>
      <button class="btn iconbtn" id="tNext" type="button" aria-label="Next temple">▶</button>
    </div>`}
    <button class="btn big" id="startBtn" type="button">START</button><br>
    <button class="btn" id="backBtn" type="button">BACK</button>
  </div>`);

  const xgrid = $('xgrid'), seg = $('seg');
  for (const e of CONFIG.explorers) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'btn xcard'; b.setAttribute('role', 'radio'); b.dataset.id = e.id;
    const c = document.createElement('canvas'); c.width = HERO.w; c.height = HERO.h; c.className = 'xface';
    drawHero(c.getContext('2d'), 0, 0, 1, null, e.id);
    const txt = document.createElement('span'); txt.className = 'xtext';
    txt.innerHTML = `<b>${esc(e.name)}</b><span>${esc(e.perkText)}</span>`;
    b.append(c, txt);
    b.onclick = () => { pick.explorer = e.id; savePick(); audio.sfx('pick'); refresh(); };
    xgrid.append(b);
  }
  for (const d of CONFIG.difficulties) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'btn segbtn'; b.setAttribute('role', 'radio'); b.dataset.id = d.id; b.textContent = d.name;
    b.onclick = () => { pick.difficulty = d.id; savePick(); audio.sfx('pick'); refresh(); };
    seg.append(b);
  }

  function refresh() {
    xgrid.querySelectorAll('.xcard').forEach(b => { const on = b.dataset.id === pick.explorer; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); });
    seg.querySelectorAll('.segbtn').forEach(b => { const on = b.dataset.id === pick.difficulty; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); });
    $('diffNote').textContent = CONFIG.difficulties.find(d => d.id === pick.difficulty).note;
    setHeroLook(pick.explorer);
    if (daily) {
      const d = dailyInfo();
      const res = d.result ? (d.result.ok ? `You escaped today in ${fmt(d.result.time)}.` : 'Today\'s dash got away from you.') : '';
      $('dailyNote').innerHTML = `3 rooms. ${fmt(CONFIG.daily.clockSeconds)} on the clock. Everyone gets the same dash today.<br>` +
        (d.played ? `<b>${res}</b> Replays are just for practice. A new dash arrives at midnight.` : '<b>Your first try today is the one that counts.</b>') +
        `<br>Streak: ${d.streak} day${d.streak === 1 ? '' : 's'}${d.best ? ' · Best: ' + d.best : ''}`;
      $('startBtn').textContent = d.played ? 'PRACTICE' : 'START';
      return;
    }
    const t = DATA.temples[ti], open = unlocked(ti);
    const best = store.get('best', {})[t.id + '.' + pick.difficulty];
    $('tInfo').innerHTML = `<b>${ti + 1}/${DATA.temples.length} ${esc(t.name.toUpperCase())}</b><br>` +
      (open ? `<span>${esc(t.twistText)}</span><br><span class="stat2">${best ? 'BEST ' + fmt(best) : 'No escape yet on ' + diffWord(pick.difficulty)}</span>`
        : `<span>LOCKED. Escape ${esc(DATA.temples[ti - 1].name)} to open it.</span>`);
    $('startBtn').disabled = !open;
    $('tPrev').disabled = ti === 0; $('tNext').disabled = ti === DATA.temples.length - 1;
    useTemple(t);
    if (open) { pick.temple = t.id; savePick(); }
  }
  if (!daily) {
    $('tPrev').onclick = () => { ti = Math.max(0, ti - 1); audio.sfx('pick'); refresh(); };
    $('tNext').onclick = () => { ti = Math.min(DATA.temples.length - 1, ti + 1); audio.sfx('pick'); refresh(); };
  }
  $('startBtn').onclick = () => { audio.unlock(); const go = () => begin(mode); if (store.get('seenHowto', false)) go(); else showHowto(go, true); };
  $('backBtn').onclick = showTitle;
  refresh();
}

function showHowto(then, starting) {
  const P = CONFIG.penalties;
  showOverlay(`<div class="card">
    <h2 class="headline win sm">HOW TO PLAY</h2>
    <ol class="howto">
      <li><b>Walk:</b> tap where the explorer should go, or use the arrow keys.</li>
      <li><b>Solve:</b> walk up to the stone tablet and crack its lock. The door opens.</li>
      <li><b>One clock</b> covers the whole temple. Wrong sums cost ${P.mathWrong} seconds. Hints cost ${P.hint}.</li>
      <li><b>Grab the treasure,</b> then jump and dodge your way out. Each bonk costs ${P.actionHit} seconds.</li>
      <li>Reach the exit before the clock hits zero!</li>
    </ol>
    <button class="btn big" id="goBtn" type="button">${starting ? 'START' : 'GOT IT'}</button>
  </div>`);
  $('goBtn').onclick = () => { store.set('seenHowto', true); then(); };
}

function showSettings(back) {
  const motion = store.get('motion', 'auto');
  showOverlay(`<div class="card">
    <h2 class="headline win sm">SETTINGS</h2>
    <div class="setrow"><span>Sound</span><button class="btn" id="sSound" type="button"></button></div>
    <div class="setrow"><span>Less motion<br><small>No shaking or flashing. Auto follows this device.</small></span><button class="btn" id="sMotion" type="button"></button></div>
    <div class="setrow"><span>Saved progress<br><small>Best times, unlocked temples and streak, kept only on this device.</small></span><button class="btn" id="sErase" type="button">ERASE</button></div>
    <button class="btn" id="sHow" type="button">HOW TO PLAY</button><br>
    <button class="btn big" id="sBack" type="button">DONE</button>
  </div>`);
  const sSound = $('sSound'), sMotion = $('sMotion'), sErase = $('sErase');
  const paint = () => {
    sSound.textContent = store.get('muted', false) ? 'OFF' : 'ON';
    sMotion.textContent = store.get('motion', 'auto').toUpperCase();
  };
  sSound.onclick = () => { const m = !store.get('muted', false); store.set('muted', m); applyMute(m); audio.sfx('pick'); paint(); };
  sMotion.onclick = () => { const order = ['auto', 'on', 'off'], cur = store.get('motion', motion); store.set('motion', order[(order.indexOf(cur) + 1) % 3]); applyMotion(); audio.sfx('pick'); paint(); };
  let armed = false;
  sErase.onclick = () => {
    if (!armed) { armed = true; sErase.textContent = 'TAP AGAIN TO ERASE'; return; }
    store.clear(); loadPick(); applyMute(false); applyMotion();
    if (IN_RUN.includes(g.state)) { sErase.textContent = 'ERASED'; sErase.disabled = true; } else showTitle();
  };
  $('sHow').onclick = () => showHowto(() => showSettings(back));
  $('sBack').onclick = back;
  paint();
}

function showPause() {
  showOverlay(`<div class="card">
    <h2 class="headline win sm">PAUSED</h2>
    <p>The clock is stopped and the puzzle is hidden.</p>
    <button class="btn big" id="resumeBtn" type="button">RESUME</button><br>
    <button class="btn" id="pSetBtn" type="button">SETTINGS</button>
    <button class="btn" id="quitBtn" type="button">QUIT</button>
    <p class="small">Run seed ${g.seed}</p>
  </div>`);
  $('resumeBtn').onclick = () => setPaused(false);
  $('pSetBtn').onclick = () => showSettings(showPause);
  $('quitBtn').onclick = () => showTitle();
}

function setPaused(p) {
  if (p === g.paused) return;
  if (p && !IN_RUN.includes(g.state)) return;
  g.paused = p;
  keys.left = keys.right = false; inp.pad = 0; inp.jump = false;
  panel.style.visibility = p ? 'hidden' : 'visible';
  if (p) { audio.music(false); showPause(); } else { hideOverlay(); audio.music(true); }
}

// ---------------------------------------------------------------- the run
// mode is 'temple' or 'daily'. A seed can be forced for replays.
function begin(mode, seed) {
  const daily = mode === 'daily', diff = pick.difficulty, day = today();
  const temple = daily ? DATA.temples[hashSeed(day) % DATA.temples.length] : DATA.temples[templeIndex(pick.temple)];
  let fixed = daily || seed != null;
  if (seed == null) {
    if (daily) seed = hashSeed('daily|' + day + '|' + diff);
    else if (params.has('seed') && !usedParamSeed) { usedParamSeed = true; fixed = true; seed = Number(params.get('seed')) >>> 0; }
    else seed = (Math.random() * 2 ** 32) >>> 0;
  }
  const seenAll = store.get('seenRiddles', {});
  const run = buildRun(seed, { difficulty: diff, bank: DATA.riddles, temple: temple.id, mode, seen: seenAll[diff] || [], ignoreSeen: fixed });
  if (run.resetSeen) { const drop = new Set(run.resetIds); seenAll[diff] = (seenAll[diff] || []).filter(id => !drop.has(id)); store.set('seenRiddles', seenAll); }

  const ex = explorerOf(pick.explorer);
  Object.assign(g, { mode, diff, seed, rooms: run.rooms, fixedRiddles: fixed, twist: daily ? 'none' : temple.twist,
    clock: daily ? CONFIG.daily.clockSeconds : CONFIG.clockSeconds, explorer: ex, perk: ex.perk,
    freeHintUsed: false, freeHitUsed: false, tremorIdx: 0, tremor: 0, lastSec: -1, paused: false, monkey: null, monkeyTimer: 0, counted: false, day });
  g.timeLeft = g.clock;
  if (daily) {
    // The first try of the day is the one that counts, even if it is abandoned.
    const d = store.get('daily', {}) || {};
    if (d.day !== day) { g.counted = true; d.day = day; d.result = { ok: false, time: null, diff }; store.set('daily', d); }
  }
  setHeroLook(ex.id);
  useTemple(temple);
  audio.setIntensity(0);
  panel.style.visibility = 'visible';
  hideOverlay();
  audio.music(true);
  enterRoom(0);
}

const countedRooms = () => g.rooms.filter(r => r.type !== 'treasure').length;
function roomNumber(i) { return g.rooms.slice(0, i + 1).filter(r => r.type !== 'treasure').length; }

function enterRoom(i) {
  const room = g.rooms[i];
  g.roomIndex = i; g.room = room; g.ui = null; g.act = null; g.doorOpen = 0; g.monkey = null; g.monkeyTimer = 0;
  g.walkT = 0; g.ventSafe = 0;
  room.solved = false; room.stepIndex = 0; room.freeMiss = false; room.monkeyDone = false; room.bubbleGot = false;
  g.hero = { x: 8, v: 0, target: null, targetDir: 0, facing: 1, moving: false };
  keys.left = keys.right = false;
  roomLabel.textContent = room.type === 'treasure' ? 'TREASURE ROOM' : `${g.mode === 'daily' ? 'DAILY' : 'ROOM'} ${roomNumber(i)}/${countedRooms()}`;
  toast('');
  if (room.type === 'runner' || room.type === 'dodge') startAction();
  else {
    g.state = 'walk';
    tip(room.type === 'treasure' ? 'There it is! Go and grab the golden frog.' : WALK_TIPS[g.twist] || WALK_TIPS.none);
  }
}

function nextRoom() {
  if (g.roomIndex + 1 >= g.rooms.length) win(); else enterRoom(g.roomIndex + 1);
}

// ---- puzzles
function openPuzzle() {
  g.state = 'puzzle';
  g.hero.target = null; g.hero.moving = false; g.hero.v = 0;
  mountStep();
}

function mountStep() {
  const room = g.room, step = room.steps[room.stepIndex];
  panel.innerHTML = '';
  const head = document.createElement('div'); head.className = 'phead';
  const title = document.createElement('span'); title.className = 'ptitle'; title.textContent = LOCK_NAMES[room.type];
  const pips = document.createElement('span'); pips.className = 'pips';
  pips.textContent = room.steps.map((_, i) => i < room.stepIndex ? '■' : '□').join('');
  pips.setAttribute('aria-label', `Step ${room.stepIndex + 1} of ${room.steps.length}`);
  const hb = document.createElement('button'); hb.className = 'btn hintbtn'; hb.type = 'button';
  const freeHint = () => g.perk === 'riddleHint' && room.type === 'riddle' && !g.freeHintUsed;
  const label = () => { hb.textContent = freeHint() ? 'HINT FREE' : `HINT −${CONFIG.penalties.hint}s`; };
  label();
  hb.onclick = () => {
    if (g.state !== 'puzzle' || !g.ui) return;
    returnMonkey(true);
    if (!g.ui.hint()) return;
    g.hints = (g.hints || 0) + 1;
    if (freeHint()) { g.freeHintUsed = true; audio.sfx('free'); clockNote('FREE!', true); label(); }
    else { penalty(CONFIG.penalties.hint); audio.sfx('hint'); }
  };
  head.append(title, pips, hb);
  const body = document.createElement('div'); body.className = 'pbody';
  panel.append(head, body);
  g.ui = MOUNT[room.type](body, step, puzzleApi);
  g.monkey = null;
  g.monkeyTimer = g.twist === 'monkey' && !room.monkeyDone && room.stepIndex >= room.fx.monkeyStep ? T.monkey.delaySeconds : 0;
  if (room.type === 'riddle' && !g.fixedRiddles) {
    const seenAll = store.get('seenRiddles', {}), list = seenAll[g.diff] || [];
    if (!list.includes(step.id)) { list.push(step.id); seenAll[g.diff] = list; store.set('seenRiddles', seenAll); }
  }
}

const puzzleApi = {
  sfx: audio.sfx,
  solved: stepSolved,
  wrong() {
    // Dot's perk: the first wrong sum in each number lock costs nothing
    if (g.perk === 'mathFree' && !g.room.freeMiss) { g.room.freeMiss = true; audio.sfx('free'); clockNote('FREE MISS!', true); return; }
    penalty(CONFIG.penalties.mathWrong); audio.sfx('wrong');
  },
  // Rafi's perk: wrong taps never freeze the eye lock
  lockMs: () => g.perk === 'noLockout' ? 0 : CONFIG.finditLockoutMs
};

// The jungle monkey gives back what it took. quiet skips the "got it back" sound.
function returnMonkey(quiet) {
  if (!g.monkey) return;
  g.monkey.restore(); g.monkey = null;
  toast('');
  if (!quiet) audio.sfx('back');
}

function stepSolved() {
  if (g.state !== 'puzzle') return;
  const room = g.room;
  if (g.monkey) { g.monkey = null; toast(''); }
  g.monkeyTimer = 0;
  room.stepIndex++;
  if (room.stepIndex < room.steps.length) { audio.sfx('ok'); mountStep(); }
  else roomCleared('ROOM CLEARED!');
}

function roomCleared(msg) {
  g.room.solved = true; g.ui = null;
  g.state = 'cleared'; g.timer = CONFIG.roomClearedMs / 1000;
  toast(msg); tip(msg, true);
  audio.sfx(g.room.type === 'treasure' ? 'grab' : 'clear');
  if (g.room.steps) audio.sfx('door');
}

function afterCleared() {
  toast('');
  const type = g.room.type;
  if (type === 'treasure' || type === 'runner' || type === 'dodge') nextRoom();
  else { g.state = 'walk'; tip('The door is open. Go, go, go! →'); }
}

// ---- action rooms
function startAction() {
  const room = g.room;
  g.act = room.type === 'runner' ? new Runner(room.course) : new Dodge(room.course);
  if (room.type === 'dodge') { g.act.slip = g.twist === 'ice'; g.act.push = g.twist === 'swim' ? -T.swim.current : 0; }
  panel.innerHTML = '';
  const t = document.createElement('div'); t.className = 'tip';
  const pads = document.createElement('div'); pads.className = 'pads';
  const mkPad = (label, name, down, up) => {
    const b = document.createElement('button'); b.className = 'btn pad'; b.type = 'button'; b.textContent = label; b.setAttribute('aria-label', name);
    b.addEventListener('pointerdown', e => { e.preventDefault(); audio.unlock(); down(); });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, up);
    pads.append(b);
  };
  if (room.type === 'runner') {
    t.textContent = 'The floor is crumbling! JUMP the gaps: tap anywhere, or press SPACE.';
    mkPad('JUMP', 'Jump', () => { inp.jump = true; }, () => {});
  } else {
    t.textContent = 'Rocks! Watch the shadows. Tap where to run, or hold ← →.';
    mkPad('◀', 'Run left', () => { inp.pad = -1; }, () => { if (inp.pad === -1) inp.pad = 0; });
    mkPad('▶', 'Run right', () => { inp.pad = 1; }, () => { if (inp.pad === 1) inp.pad = 0; });
  }
  const bar = document.createElement('div'); bar.className = 'bar'; bar.innerHTML = '<i id="actBar"></i>';
  panel.append(t, pads, bar);
  ready('GET READY…');
}

function ready(msg) {
  g.state = 'ready'; g.timer = CONFIG.readyMs / 1000;
  inp.jump = false;
  toast(msg);
}

// ---- endings
function shareLink() {
  const h = location.hostname;
  const isPublic = /^https?:$/.test(location.protocol) && h && h !== 'localhost' && !h.endsWith('.localhost') && !/^[\d.:\[\]a-f]+$/i.test(h);
  return isPublic ? ' ' + location.origin + location.pathname : '';
}
// Uses the device's own share sheet when there is one, otherwise the clipboard. Nothing is sent anywhere by the game.
async function share(text, btn) {
  try { if (navigator.share) { await navigator.share({ text }); return; } }
  catch (e) { if (e && e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(text); btn.textContent = 'COPIED!'; return; } catch (e) { /* fall through */ }
  if (!overlay.querySelector('.sharebox')) {
    const ta = document.createElement('textarea'); ta.className = 'sharebox'; ta.readOnly = true; ta.value = text; ta.rows = 3;
    ta.setAttribute('aria-label', 'Copy this to share');
    btn.after(ta); ta.focus(); ta.select();
  }
}

function endButtons(shareText, againLabel) {
  if ($('shareBtn')) $('shareBtn').onclick = () => share(shareText, $('shareBtn'));
  $('againBtn').onclick = () => begin(g.mode);
  $('pickBtn').onclick = () => showPick(g.mode);
  $('titleBtn').onclick = showTitle;
}

function win() {
  g.state = 'won'; g.ui = null;
  app.classList.remove('danger');
  audio.music(false); audio.sfx('win');
  const used = Math.round((g.clock - g.timeLeft) * 10) / 10, left = fmt(g.timeLeft);
  tip(''); toast('');
  let body, shareText;
  if (g.mode === 'daily') {
    const d = store.get('daily', {}) || {};
    if (g.counted && d.day === g.day) {
      d.result = { ok: true, time: used, diff: g.diff };
      d.streak = d.lastWin === dayBefore(g.day) ? (d.streak || 0) + 1 : 1;
      d.lastWin = g.day; d.best = Math.max(d.best || 0, d.streak);
      store.set('daily', d);
    }
    const info = dailyInfo();
    body = `<p>You escaped today's Daily Dash with <b>${left}</b> left on the clock.</p>` +
      (g.counted ? `<p class="stat">STREAK: ${info.streak} DAY${info.streak === 1 ? '' : 'S'}</p><p>Come back tomorrow for a new dash.</p>`
        : '<p>That was a practice run. Your first try today is the one that counted.</p>');
    shareText = `JUST IN TOMB! Daily Dash ${g.day}: I escaped on ${diffWord(g.diff)} with ${left} to spare.` + (g.counted && info.streak > 1 ? ` Streak: ${info.streak} days.` : '') + shareLink();
  } else {
    const key = g.temple.id + '.' + g.diff, bests = store.get('best', {}), old = bests[key];
    const isBest = old == null || used < old;
    if (isBest) { bests[key] = used; store.set('best', bests); }
    const cleared = store.get('cleared', []), ti = templeIndex(g.temple.id), next = DATA.temples[ti + 1];
    const opens = next && !cleared.includes(g.temple.id);
    if (!cleared.includes(g.temple.id)) { cleared.push(g.temple.id); store.set('cleared', cleared); }
    body = `<p>You made it out of ${esc(g.temple.name)} with the golden frog and <b>${left}</b> left on the clock.</p>
      <p class="stat">YOUR TIME ${fmt(used)}${isBest ? ' · NEW BEST!' : ''}</p>
      ${!isBest ? `<p>Best on ${diffWord(g.diff)}: ${fmt(old)}</p>` : ''}
      ${opens ? `<p class="stat unlock">NEW TEMPLE OPEN: ${esc(next.name.toUpperCase())}</p>` : ''}`;
    shareText = `JUST IN TOMB! I escaped ${g.temple.name} on ${diffWord(g.diff)} with ${left} to spare. Can you beat that?` + shareLink();
  }
  showOverlay(`<div class="card">
    <h2 class="headline win">JUST IN TOMB!</h2>
    ${body}
    <button class="btn big" id="shareBtn" type="button">SHARE</button><br>
    <button class="btn" id="againBtn" type="button">${g.mode === 'daily' ? 'PRACTICE AGAIN' : 'PLAY AGAIN'}</button>
    <button class="btn" id="pickBtn" type="button">${g.mode === 'daily' ? 'DAILY MENU' : 'CHANGE EXPLORER OR TEMPLE'}</button>
    <button class="btn" id="titleBtn" type="button">TITLE</button>
    <p class="small">${g.mode === 'daily' ? 'Everyone gets this same dash today.' : 'Every puzzle gets reshuffled.'} Run seed ${g.seed}</p>
  </div>`);
  endButtons(shareText);
}

function lose() {
  g.state = 'lost'; g.timer = 0; g.ui = null; g.timeLeft = 0; g.lostShown = false; g.monkey = null;
  app.classList.remove('danger');
  audio.music(false); audio.sfx('lose');
  tip('The temple is coming down!', true);
  toast('');
}

function showLost() {
  g.lostShown = true;
  const daily = g.mode === 'daily';
  showOverlay(`<div class="card">
    <h2 class="headline lose">RUINED IT!</h2>
    <p>The clock ran out and the temple caved in. You crawl out of the dust, coughing, with no frog.</p>
    <p>You got as far as room ${roomNumber(g.roomIndex)} of ${countedRooms()}.</p>
    ${daily ? `<p>${g.counted ? 'That was today\'s counted try. A new dash arrives at midnight.' : 'That was a practice run.'}</p>` : ''}
    <button class="btn big" id="againBtn" type="button">${daily ? 'PRACTICE AGAIN' : 'TRY AGAIN'}</button><br>
    <button class="btn" id="pickBtn" type="button">${daily ? 'DAILY MENU' : 'CHANGE EXPLORER OR TEMPLE'}</button>
    <button class="btn" id="titleBtn" type="button">TITLE</button>
    <p class="small">${daily ? 'Everyone gets this same dash today.' : 'Back to the first room, every puzzle reshuffled.'} Run seed ${g.seed}</p>
  </div>`);
  endButtons('');
}

// ---------------------------------------------------------------- update
function update(dt) {
  if (g.toastT > 0) { g.toastT -= dt; if (g.toastT <= 0) toastEl.textContent = ''; }
  if (g.tremor > 0) g.tremor -= dt;

  if (RUNNING.includes(g.state)) {
    g.timeLeft -= dt;
    const P = CONFIG.pressure, left = g.timeLeft / g.clock;
    audio.setIntensity(1 - left);
    // a short tremor each time another quarter of the clock is gone
    if (g.tremorIdx < P.tremorAt.length && left < P.tremorAt[g.tremorIdx]) { g.tremorIdx++; g.tremor = P.tremorSeconds; audio.sfx('rumble'); }
    // heartbeat in the last minute, alarm pips at the very end
    const sec = Math.ceil(g.timeLeft);
    if (sec !== g.lastSec) {
      g.lastSec = sec;
      if (sec > 0 && sec <= P.alarmBelow) audio.sfx('alarm');
      else if (sec > 0 && sec <= P.heartbeatBelow) audio.sfx('heart');
    }
  }
  if (IN_RUN.includes(g.state)) {
    app.classList.toggle('danger', g.timeLeft < CONFIG.pressure.heartbeatBelow);
    if (g.timeLeft <= 0) { lose(); return; }
  }

  if (g.state === 'walk') updateWalk(dt);
  else if (g.state === 'puzzle') {
    if (g.monkey) g.monkey.t += dt;
    if (g.monkeyTimer > 0) {
      g.monkeyTimer -= dt;
      if (g.monkeyTimer <= 0 && g.ui && g.ui.steal) {
        const s = g.ui.steal();
        if (s) { g.monkey = { restore: s.restore, label: s.label, t: 0 }; g.room.monkeyDone = true; toast('MONKEY! TAP IT!'); audio.sfx('monkey'); }
      }
    }
  } else if (g.state === 'cleared') {
    if (g.room.steps) g.doorOpen = Math.min(1, g.doorOpen + dt * 1.6);
    g.timer -= dt;
    if (g.timer <= 0) { g.doorOpen = g.room.steps ? 1 : 0; afterCleared(); }
  } else if (g.state === 'ready') {
    g.timer -= dt;
    if (g.timer <= 0) { g.state = 'action'; inp.jump = false; toast('GO!', 0.5); audio.sfx('go'); }
  } else if (g.state === 'action') {
    const dir = Math.sign((keys.left ? -1 : 0) + (keys.right ? 1 : 0) + inp.pad);
    const res = g.act.update(dt, { jump: inp.jump, dir });
    inp.jump = false;
    if (g.act.jumped) { g.act.jumped = false; audio.sfx('jump'); }
    const bar = $('actBar'); if (bar) bar.style.width = (g.act.progress() * 100) + '%';
    if (res === 'hit') {
      if (g.perk === 'actionFree' && !g.freeHitUsed) {
        // Juno's perk: the first bonk of the dash is shrugged off
        g.freeHitUsed = true; g.act.shield(CONFIG.perks.shieldSeconds);
        audio.sfx('free'); toast('FREE PASS!', 1);
      } else {
        audio.sfx('hit'); penalty(CONFIG.penalties.actionHit);
        g.act.reset();
        ready(g.room.type === 'runner' ? 'WHOOPS! AGAIN…' : 'BONK! AGAIN…');
      }
    } else if (res === 'done') {
      roomCleared(g.roomIndex + 1 >= g.rooms.length ? 'YOU MADE IT!' : 'ROOM CLEARED!');
    }
  } else if (g.state === 'lost') {
    g.timer += dt;
    if (g.timer > 2 && !g.lostShown) showLost();
  }
}

// What a lava vent is doing right now: 'off', 'warn' or 'on'.
function ventState(i) {
  const V = T.vents, ph = (g.walkT + g.room.fx.ventPhase + i * V.period / 2) % V.period;
  return ph >= V.period - V.on ? 'on' : ph >= V.period - V.on - V.warn ? 'warn' : 'off';
}
const bubbleY = () => FLOOR_Y - 2 - (g.walkT * T.swim.bubbleRise) % 44;

function updateWalk(dt) {
  const h = g.hero, room = g.room, tw = g.twist;
  g.walkT += dt;
  let dir = (keys.left ? -1 : 0) + (keys.right ? 1 : 0);
  if (dir) h.target = null;
  else if (h.target != null) {
    const d = h.target - h.x;
    // on ice the hero lets go once the spot is reached, and slides on past it
    if (Math.abs(d) < 1 || (tw === 'ice' && Math.sign(d) !== h.targetDir)) h.target = null; else dir = Math.sign(d);
  }
  const max = CONFIG.heroSpeed * (tw === 'swim' ? T.swim.speedFactor : 1);
  if (tw === 'ice') {
    if (dir) h.v = clamp(h.v + dir * T.ice.accel * dt, -max, max);
    else { const f = T.ice.friction * dt; h.v = Math.abs(h.v) <= f ? 0 : h.v - Math.sign(h.v) * f; }
  } else h.v = dir * max;
  h.moving = !!dir;
  if (dir) h.facing = dir;
  const drift = tw === 'swim' ? -T.swim.current : 0;      // the sunken temple's current
  const hi = room.solved ? W : DOOR_X - 8;
  const nx = h.x + (h.v + drift) * dt;
  h.x = clamp(nx, 4, hi);
  if (h.x !== nx) h.v = 0;

  if (tw === 'vents') {
    if (g.ventSafe > 0) g.ventSafe -= dt;
    T.vents.xs.forEach((vx, i) => {
      if (g.ventSafe > 0 || ventState(i) !== 'on' || h.x + 8 <= vx || h.x + 2 >= vx + 6) return;
      penalty(T.vents.penalty); audio.sfx('sizzle'); toast('HOT!', 0.7);
      h.x = h.x + 5 < vx + 3 ? vx - 12 : vx + 8;       // hop back out the side the hero came from
      h.target = null; h.v = 0; g.ventSafe = T.vents.on + 0.1;
    });
  }
  if (tw === 'swim' && !room.bubbleGot && Math.abs(h.x + 5 - room.fx.bubbleX) < 8 && bubbleY() > FLOOR_Y - 24) {
    room.bubbleGot = true; bonus(T.swim.bubbleBonus); audio.sfx('bubble');
  }

  if (!room.solved) {
    const there = tw === 'ice' ? Math.abs(h.x - PED_STOP) <= T.ice.stopZone && Math.abs(h.v) <= T.ice.stopSpeed : h.x >= PED_STOP - 1.5;   // a tap just short of the tablet still counts
    if (there) {
      if (tw !== 'ice') h.x = PED_STOP;
      h.moving = false; h.target = null; h.v = 0;
      if (room.type === 'treasure') roomCleared('GOT IT! NOW RUN!'); else openPuzzle();
    }
  } else if (h.x >= DOOR_X) nextRoom();
}

// ---------------------------------------------------------------- draw
function render(t) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const pal = g.pal, still = reduce(), inRun = IN_RUN.includes(g.state);
  const shaking = (RUNNING.includes(g.state) && !g.paused && (g.timeLeft < CONFIG.pressure.shakeBelow || g.tremor > 0)) || (g.state === 'lost' && g.timer < 2);
  if (!still && shaking && Math.random() < 0.35) ctx.translate(Math.round(Math.random() * 2 - 1), Math.round(Math.random() * 2 - 1));
  const r = g.room;
  if (!r) drawRoom(ctx, t, { pal, type: 'title' });
  else if (g.act) g.act.draw(ctx, t, pal);
  else {
    drawRoom(ctx, t, { pal, type: r.type, solved: r.solved, doorOpen: g.doorOpen });
    if (g.twist === 'vents') T.vents.xs.forEach((vx, i) => drawVent(ctx, pal, vx, g.state === 'walk' ? ventState(i) : 'off', t));
    const swim = g.twist === 'swim';
    const bob = swim && !still ? Math.round(Math.sin(t * 3)) : 0;
    drawHero(ctx, g.hero.x, FLOOR_Y - HERO.h - (swim ? 3 + bob : 0), g.hero.facing, g.hero.moving || (swim && g.state === 'walk') ? t : null);
    if (swim && !r.bubbleGot && (g.state === 'walk' || g.state === 'puzzle')) drawBubble(ctx, r.fx.bubbleX, bubbleY());
    if (g.monkey) drawMonkey(ctx, pal, 96, t, still);
  }
  if (g.temple && g.temple.decor === 'sea') { ctx.fillStyle = 'rgba(40,120,190,0.16)'; ctx.fillRect(0, 0, W, H); }
  if (inRun || g.state === 'lost') {
    const level = clamp(1 - g.timeLeft / g.clock, 0, 1), from = CONFIG.pressure.riseFrom;
    drawCollapse(ctx, t, { pal, level, rise: (level - (1 - from)) / from, action: !!g.act, still });
  }
  if (g.state === 'lost') drawCaveIn(ctx, g.timer, pal);

  const txt = fmt(g.timeLeft);
  if (clockEl.textContent !== txt) clockEl.textContent = txt;
  clockEl.classList.toggle('low', g.timeLeft < 60);
}

let last = 0;
function frame(ts) {
  const dt = Math.min(0.05, (ts - last) / 1000);
  last = ts;
  if (!g.paused) update(dt);
  render(ts / 1000);
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- input
window.addEventListener('keydown', e => {
  audio.unlock();
  if (e.key === 'Escape') { if (IN_RUN.includes(g.state)) setPaused(!g.paused); return; }
  if (g.paused || !overlay.hidden) return;
  if (g.state === 'puzzle') {
    if (g.monkey && e.key === ' ') { returnMonkey(); e.preventDefault(); return; }   // SPACE shoos the monkey
    if (g.ui && g.ui.key(e)) e.preventDefault();
    return;
  }
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    const dir = e.key === 'ArrowLeft' ? -1 : 1;
    keys[dir < 0 ? 'left' : 'right'] = true;
    // even the quickest tap of an arrow key takes one small step
    if (g.state === 'walk' && !e.repeat) g.hero.tapTarget = clamp(g.hero.x + dir * 8, 4, W - 10);
    e.preventDefault();
  }
  else if (e.key === ' ' || e.key === 'ArrowUp') { if (g.state === 'action' && !e.repeat) inp.jump = true; e.preventDefault(); }
});
window.addEventListener('keyup', e => {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  keys[e.key === 'ArrowLeft' ? 'left' : 'right'] = false;
  if (g.state === 'walk' && g.hero.tapTarget != null) {
    const dir = e.key === 'ArrowLeft' ? -1 : 1;
    if ((g.hero.tapTarget - g.hero.x) * dir > 0) { g.hero.target = g.hero.tapTarget; g.hero.targetDir = dir; }   // finish the step
    g.hero.tapTarget = null;
  }
});

canvas.addEventListener('pointerdown', e => {
  audio.unlock();
  if (g.paused) return;
  const rect = canvas.getBoundingClientRect();
  const x = (e.clientX - rect.left) / rect.width * W - HERO.w / 2;
  if (g.state === 'walk') { g.hero.target = clamp(x, 4, W - 10); g.hero.targetDir = Math.sign(g.hero.target - g.hero.x); }
  else if (g.state === 'puzzle') returnMonkey();          // a tap anywhere on the scene shoos the monkey
  else if (g.state === 'action') {
    if (g.room.type === 'runner') inp.jump = true;
    else g.act.setTarget(clamp(x, 2, W - 12));
  }
});

$('pauseBtn').onclick = () => setPaused(!g.paused);
const muteBtn = $('muteBtn');
function applyMute(m) { audio.setMuted(m); muteBtn.classList.toggle('off', m); muteBtn.setAttribute('aria-pressed', String(m)); }
muteBtn.onclick = () => { audio.unlock(); const m = !store.get('muted', false); store.set('muted', m); applyMute(m); };
applyMute(store.get('muted', false));
applyMotion();
if (sysReduce.addEventListener) sysReduce.addEventListener('change', applyMotion);

window.addEventListener('pointerdown', () => audio.unlock(), { once: true });
window.addEventListener('resize', fit);
if (!DEBUG) {
  document.addEventListener('visibilitychange', () => { if (document.hidden) setPaused(true); });
  window.addEventListener('blur', () => setPaused(true));
}

// ---------------------------------------------------------------- boot
async function boot() {
  fit();
  try {
    const [riddles, temples] = await Promise.all([
      fetch('data/riddles.json').then(r => r.json()),
      fetch('data/temples.json').then(r => r.json())
    ]);
    DATA = { riddles, temples: temples.temples };
  } catch (e) {
    showOverlay('<div class="card"><h2 class="headline lose">CAN\'T LOAD</h2><p>The game files did not load. Open the game through a web address (http://...), not by double-clicking the file.</p></div>');
    return;
  }
  loadPick();
  showTitle();
  requestAnimationFrame(ts => { last = ts; frame(ts); });
  if (DEBUG) {
    // Test hooks, only with ?debug in the address. Debug play uses its own separate saves.
    window.__jit = {
      g, CONFIG, store, begin, setPaused, showTitle, showPick, returnMonkey,
      pick(o) { Object.assign(pick, o); savePick(); },
      tick(dt, n = 1) { for (let i = 0; i < n; i++) update(dt); render(performance.now() / 1000); },
      solveStep() { stepSolved(); },
      state() { return { state: g.state, mode: g.mode, room: g.roomIndex, type: g.room && g.room.type, step: g.room && g.room.stepIndex, time: g.timeLeft, heroX: g.hero.x, twist: g.twist, monkey: !!g.monkey }; }
    };
  }
}
boot();
