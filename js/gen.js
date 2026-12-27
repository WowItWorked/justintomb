// Builds a whole run from one seed: puzzle rooms, their steps, and the action-room courses.
// Everything here is pure data so it can be tested without the screen.
import { CONFIG } from '../data/config.js';
import { makeRng } from './rng.js';
import { GLYPH_IDS, FLIPPABLE } from './sprites.js';

const mk = (kind, params, text, answer, tip) => ({ kind, params, text, answer, tip });

// ---------------------------------------------------------------- Math
// Easy is about grades 1-3, Medium about grades 5-7, Hard is teens and adults.
const MATH = {
  easy: {
    addsub(r) {
      const op = r.pick(['+', '−']);
      let a = r.int(3, 12), b = r.int(2, 9);
      if (op === '−') { a = r.int(6, 18); b = r.int(2, Math.min(9, a - 1)); }
      return mk('addsub', { a, b, op }, `${a} ${op} ${b} = ?`, op === '+' ? a + b : a - b,
        op === '+' ? 'Start at the bigger number and count on.' : 'Start at the first number and count back.');
    },
    missingAdd(r) {
      const a = r.int(2, 9), x = r.int(2, 9);
      return mk('missingAdd', { a, c: a + x }, `${a} + ? = ${a + x}`, x, 'How many more do you need to get from the first number to the last?');
    },
    add3(r) {
      const a = r.int(1, 6), b = r.int(1, 6), c = r.int(1, 6);
      return mk('add3', { a, b, c }, `${a} + ${b} + ${c} = ?`, a + b + c, 'Add two of them first, then add the last one.');
    },
    seq(r) {
      const step = r.pick([2, 5, 10]), start = step * r.int(1, 4);
      const terms = [0, 1, 2, 3].map(i => start + i * step);
      return mk('seq', { terms, rule: 'arith' }, `${terms.join(', ')}, ?`, start + 4 * step, 'Each number goes up by the same amount.');
    }
  },
  medium: {
    ops(r) {
      const a = r.int(3, 12), b = r.int(3, 12), op = r.pick(['+', '−']);
      const c = r.int(2, op === '−' ? Math.min(20, a * b - 1) : 20);   // never go below zero
      return mk('ops', { a, b, c, op }, `${a} × ${b} ${op} ${c} = ?`, op === '+' ? a * b + c : a * b - c, 'Multiply first, then add or subtract.');
    },
    missingMul(r) {
      const x = r.int(3, 12), b = r.int(3, 12);
      return mk('missingMul', { b, p: x * b }, `? × ${b} = ${x * b}`, x, 'Divide the answer by the number you can see.');
    },
    percent(r) {
      const p = r.pick([10, 20, 25, 50, 75]), n = 20 * r.int(1, 10);
      return mk('percent', { p, n }, `${p}% of ${n} = ?`, p * n / 100, 'Find 10% or 25% first, then build up from there.');
    },
    fraction(r) {
      const d = r.pick([3, 4, 5, 8]), num = r.int(1, d - 1), m = d * r.int(2, 12);
      return mk('fraction', { num, d, m }, `${num}/${d} of ${m} = ?`, num * m / d, 'Divide by the bottom number, then multiply by the top number.');
    },
    seq(r) {
      if (r() < 0.5) {
        const step = r.int(6, 15), start = r.int(3, 30);
        const terms = [0, 1, 2, 3].map(i => start + i * step);
        return mk('seq', { terms, rule: 'arith' }, `${terms.join(', ')}, ?`, start + 4 * step, 'Find the gap between each pair of numbers.');
      }
      const ratio = r.pick([2, 3]), start = r.int(1, 5);
      const terms = [0, 1, 2, 3].map(i => start * ratio ** i);
      return mk('seq', { terms, rule: 'geo' }, `${terms.join(', ')}, ?`, start * ratio ** 4, 'Each number is the one before it times the same number.');
    },
    equation(r) {
      const a = r.int(2, 9), x = r.int(2, 12), b = r.int(1, 20);
      return mk('equation', { a, b, c: a * x + b }, `${a}x + ${b} = ${a * x + b}.  x = ?`, x, 'Take the added number away from both sides, then divide.');
    }
  },
  hard: {
    square(r) {
      const a = r.int(11, 19), b = r.int(1, 50);
      return mk('square', { a, b }, `${a}² − ${b} = ?`, a * a - b, 'Square the first number, then subtract.');
    },
    root(r) {
      const n = r.int(6, 15), b = r.int(5, 30);
      return mk('root', { sq: n * n, b }, `√${n * n} + ${b} = ?`, n + b, 'Which number times itself gives the number under the root?');
    },
    equation(r) {
      const a = r.int(3, 12), x = r.int(3, 15), b = r.int(2, 30);
      return mk('equation', { a, b: -b, c: a * x - b }, `${a}x − ${b} = ${a * x - b}.  x = ?`, x, 'Add the subtracted number to both sides, then divide.');
    },
    pctChange(r) {
      const base = 20 * r.int(2, 20), p = 5 * r.int(1, 9), up = r() < 0.5;
      return mk('pctChange', { base, p, up }, `${base} ${up ? 'raised' : 'cut'} by ${p}% = ?`, base * (100 + (up ? p : -p)) / 100,
        'Work out the percentage of the number, then add it or take it away.');
    },
    seq(r) {
      if (r() < 0.5) {
        const s = r.int(1, 6), k = r.int(0, 9);
        const terms = [0, 1, 2, 3].map(i => (s + i) ** 2 + k);
        return mk('seq', { terms, rule: 'square', s, k }, `${terms.join(', ')}, ?`, (s + 4) ** 2 + k, 'The gaps between the numbers grow by 2 each time.');
      }
      const a = r.int(1, 9), b = r.int(a + 1, a + 9);
      const terms = [a, b, a + b, a + 2 * b];
      return mk('seq', { terms, rule: 'fib' }, `${terms.join(', ')}, ?`, 2 * a + 3 * b, 'Add the last two numbers to get the next one.');
    },
    mean(r) {
      const m = r.int(25, 60), d1 = r.int(-8, 8), d2 = r.int(-8, 8), d3 = r.int(-5, 5);
      const nums = r.shuffle([m + d1, m + d2, m + d3, m - d1 - d2 - d3]);
      return mk('mean', { nums }, `Average of ${nums.join(', ')} = ?`, m, 'Add them all up, then divide by how many there are.');
    },
    ops2(r) {
      const a = r.int(6, 12), b = r.int(6, 12), c = r.int(2, 6), d = r.int(2, 6);
      return mk('ops2', { a, b, c, d }, `${a} × ${b} − ${c} × ${d} = ?`, a * b - c * d, 'Do both multiplications before you subtract.');
    }
  }
};

export function genMathStep(r, diff, used) {
  const kinds = Object.keys(MATH[diff]);
  for (let tries = 0; tries < 200; tries++) {
    const s = MATH[diff][r.pick(kinds)](r);
    if (!used.has('m:' + s.text)) { used.add('m:' + s.text); return s; }
  }
  throw new Error('could not make a fresh math puzzle');
}

// ---------------------------------------------------------------- Find-it
// Every find-it step is a grid of cells. "targets" are the cell numbers the player must tap.
export function genFinditStep(r, diff, kind) {
  const f = CONFIG.findit[diff];
  const range = n => [...Array(n).keys()];
  if (kind === 'hidden') {
    const n = f.cols * f.rows;
    const ids = r.shuffle(GLYPH_IDS);
    const targetGlyphs = ids.slice(0, f.targets), pool = ids.slice(f.targets);
    const order = r.shuffle(range(n));
    const cells = Array(n).fill(null), targets = [];
    targetGlyphs.forEach((g, i) => { cells[order[i]] = { g, flip: false }; targets.push(order[i]); });
    for (let i = 0; i < f.clutter; i++) cells[order[f.targets + i]] = { g: r.pick(pool), flip: false };
    return { kind, cols: f.cols, rows: f.rows, cells, targets, targetGlyphs };
  }
  if (kind === 'odd') {
    const n = f.cols * f.rows;
    const g = r.pick(FLIPPABLE), t = r.int(0, n - 1);
    const other = f.odd === 'other' ? r.pick(GLYPH_IDS.filter(x => x !== g)) : null;
    const cells = range(n).map(i => i !== t ? { g, flip: false } : other ? { g: other, flip: false } : { g, flip: true });
    return { kind, cols: f.cols, rows: f.rows, cells, targets: [t] };
  }
  // spot the difference
  const n = f.cols * f.diffRows;
  const left = range(n).map(() => ({ g: r.pick(GLYPH_IDS), flip: false }));
  const targets = r.shuffle(range(n)).slice(0, f.diffs).sort((a, b) => a - b);
  const cells = left.map(c => ({ ...c }));
  targets.forEach(i => { cells[i] = { g: r.pick(GLYPH_IDS.filter(x => x !== left[i].g)), flip: false }; });
  return { kind: 'diff', cols: f.cols, rows: f.diffRows, left, cells, targets };
}

// ---------------------------------------------------------------- Riddles
export function buildRiddleStep(riddle, r, diff) {
  const answer = riddle.a.toUpperCase();
  const spare = 'ABCDEFGHIJKLMNOPRSTUVWY'.split('').filter(ch => !answer.includes(ch));
  const decoys = r.shuffle(spare).slice(0, CONFIG.riddleDecoys[diff]);
  return { kind: 'riddle', id: riddle.id, text: riddle.q, answer, hint: riddle.hint, tiles: r.shuffle(answer.split('').concat(decoys)) };
}

// ---------------------------------------------------------------- Action rooms
export function genRunner(r, diff) {
  const c = CONFIG.action.runner;
  const speed = c.speed[diff], length = Math.round(speed * CONFIG.action.seconds);
  const gaps = [];
  let x = 110;
  while (true) {
    const w = r.int(c.gapMin[diff], c.gapMax[diff]);
    if (x + w > length - 40) break;
    gaps.push({ x, w });
    x += w + r.int(c.spaceMin, c.spaceMax);
  }
  return { speed, length, gaps };
}

export function genDodge(r, diff) {
  const c = CONFIG.action.dodge;
  const rocks = [];
  let i = 0;
  for (let t = 0.6; t < CONFIG.action.seconds - c.fall[diff]; t += c.interval[diff], i++) {
    rocks.push({ t: Math.round(t * 100) / 100, x: r.int(4, 146), aim: i % c.aimEvery === c.aimEvery - 1 });
  }
  return { fall: c.fall[diff], rocks };
}

// ---------------------------------------------------------------- The run
// opts: { difficulty, bank (the riddle file), temple (id, for themed riddles), mode ('daily' for the mini temple),
//         seen (riddle ids this device has had), ignoreSeen }
export function buildRun(seed, opts) {
  const diff = opts.difficulty, daily = opts.mode === 'daily';
  const S = daily ? CONFIG.daily.steps : CONFIG.steps;
  const r = makeRng(seed);
  const used = new Set();
  const kinds = daily ? r.shuffle(['math', 'findit', 'riddle']).slice(0, 2)
    : r.shuffle(['math', 'math', 'findit', 'findit', 'riddle', 'riddle']);

  // Riddles: don't repeat one on this device until the whole bank has been seen.
  // A temple's own themed riddles join the bank there, and each riddle room gets one while any are left.
  const base = opts.bank[diff] || opts.bank.medium;
  const tb = !daily && opts.temple && opts.bank.temples && opts.bank.temples[opts.temple];
  const themed = (tb && tb[diff]) || [];
  const riddleRooms = kinds.filter(k => k === 'riddle').length, need = riddleRooms * S.riddle;
  const seen = new Set(opts.ignoreSeen || daily ? [] : opts.seen || []);
  let poolT = themed.filter(x => !seen.has(x.id)), poolB = base.filter(x => !seen.has(x.id)), resetIds = null;
  if (poolT.length + poolB.length < need) { poolT = themed; poolB = base; resetIds = themed.concat(base).map(x => x.id); }
  const shufT = r.shuffle(poolT), shufB = r.shuffle(poolB);
  const nT = Math.max(Math.min(riddleRooms, shufT.length, need), need - shufB.length);
  const picks = r.shuffle(shufT.slice(0, nT).concat(shufB.slice(0, need - nT)));

  const rooms = kinds.map(type => {
    const steps = [];
    if (type === 'math') {
      for (let i = 0; i < S.math; i++) steps.push(genMathStep(r, diff, used));
    } else if (type === 'findit') {
      const order = r.shuffle(['hidden', 'odd', 'diff']);
      for (let i = 0; i < S.findit; i++) {
        const kind = i < order.length ? order[i] : r.pick(order);
        let s, sig;
        do { s = genFinditStep(r, diff, kind); sig = 'f:' + JSON.stringify(s); } while (used.has(sig));
        used.add(sig);
        steps.push(s);
      }
    } else {
      for (let i = 0; i < S.riddle; i++) {
        const s = buildRiddleStep(picks.pop(), r, diff);
        used.add('r:' + s.id);
        steps.push(s);
      }
    }
    return { type, steps };
  });

  if (daily) rooms.push(r() < 0.5 ? { type: 'runner', course: genRunner(r, diff) } : { type: 'dodge', course: genDodge(r, diff) });
  else {
    rooms.push({ type: 'treasure' });
    rooms.push({ type: 'runner', course: genRunner(r, diff) });
    rooms.push({ type: 'dodge', course: genDodge(r, diff) });
  }

  // Details for the temple twists, from their own random stream so they never change the puzzles.
  const tr = makeRng((seed ^ 0x5bd1e995) >>> 0);
  for (const room of rooms) {
    room.fx = {
      monkeyStep: room.steps ? tr.int(0, room.steps.length - 1) : 0,   // the step the jungle monkey strikes on
      ventPhase: tr.int(0, 19) / 10,                                    // where in their beat the lava vents start
      bubbleX: tr() < 0.5 ? tr.int(24, 48) : tr.int(94, 124)            // where the air bubble rises
    };
  }
  return { seed, difficulty: diff, rooms, resetSeen: !!resetIds, resetIds };
}
