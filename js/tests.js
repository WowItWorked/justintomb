// Automated checks. Open tests.html in a browser; results are also left on window.__testResults.
import { CONFIG } from '../data/config.js';
import { buildRun, genFinditStep } from './gen.js';
import { makeRng, hashSeed } from './rng.js';
import { renderFindit } from './puzzleui.js';
import { GLYPHS, GLYPH_IDS, FLIPPABLE, glyphMatrix, EXPLORERS, HERO } from './sprites.js';
import { PED_STOP, DOOR_X } from './scene.js';

const DIFFS = ['easy', 'medium', 'hard'];
const SEEDS = 300;
const results = [];
const assert = (cond, msg) => { if (!cond) throw new Error(msg); };
function check(name, fn) {
  try { results.push({ name, ok: true, note: fn() || '' }); }
  catch (e) { results.push({ name, ok: false, note: String(e && e.message || e) }); }
}

// An independent re-check of a math answer, worked out from the puzzle's numbers and not from its stored answer.
function mathHolds(s, x) {
  const p = s.params;
  switch (s.kind) {
    case 'addsub': return (p.op === '+' ? p.a + p.b : p.a - p.b) === x;
    case 'missingAdd': return p.a + x === p.c;
    case 'add3': return p.a + p.b + p.c === x;
    case 'ops': return (p.op === '+' ? p.a * p.b + p.c : p.a * p.b - p.c) === x;
    case 'missingMul': return x * p.b === p.p;
    case 'percent': return x * 100 === p.p * p.n;
    case 'fraction': return x * p.d === p.num * p.m;
    case 'equation': return p.a * x + p.b === p.c;
    case 'square': return p.a * p.a - p.b === x;
    case 'root': return x - p.b >= 0 && (x - p.b) * (x - p.b) === p.sq;
    case 'pctChange': return x * 100 === p.base * (100 + (p.up ? p.p : -p.p));
    case 'mean': return x * p.nums.length === p.nums.reduce((a, b) => a + b, 0);
    case 'ops2': return p.a * p.b - p.c * p.d === x;
    case 'seq': {
      const t = p.terms;
      if (p.rule === 'arith') return t[1] - t[0] === t[2] - t[1] && t[2] - t[1] === t[3] - t[2] && x === t[3] + (t[1] - t[0]);
      if (p.rule === 'geo') return t[1] * t[1] === t[0] * t[2] && t[2] * t[2] === t[1] * t[3] && x * t[0] === t[3] * t[1];
      if (p.rule === 'square') return x === t[3] + (t[3] - t[2]) + 2 && (t[2] - t[1]) - (t[1] - t[0]) === 2;
      if (p.rule === 'fib') return t[2] === t[0] + t[1] && t[3] === t[1] + t[2] && x === t[2] + t[3];
      return false;
    }
  }
  throw new Error('unknown math kind ' + s.kind);
}

async function main() {
  const bank = await fetch('data/riddles.json').then(r => r.json());
  const temples = (await fetch('data/temples.json').then(r => r.json())).temples;
  const runs = {};
  for (const d of DIFFS) {
    runs[d] = [];
    // the 300 seeds are spread across the five temples
    for (let seed = 1; seed <= SEEDS; seed++) {
      const temple = temples[seed % temples.length].id;
      runs[d].push(Object.assign(buildRun(seed, { difficulty: d, bank, temple, seen: [], ignoreSeen: true }), { temple }));
    }
  }
  const eachStep = (type, fn) => { let n = 0; for (const d of DIFFS) for (const run of runs[d]) for (const room of run.rooms) if (room.type === type) for (const s of room.steps) { fn(s, d, run.seed); n++; } return n; };

  check('Runs have the right shape: 2 math, 2 find-it, 2 riddle rooms, then treasure, sprint, rocks', () => {
    for (const d of DIFFS) for (const run of runs[d]) {
      const types = run.rooms.map(r => r.type);
      assert(types.slice(6).join() === 'treasure,runner,dodge', `seed ${run.seed}: wrong ending ${types}`);
      for (const k of ['math', 'findit', 'riddle']) assert(types.slice(0, 6).filter(t => t === k).length === 2, `seed ${run.seed}: not two ${k} rooms`);
    }
    return `${SEEDS * 3} runs`;
  });

  check('Every math puzzle has exactly one right answer', () => {
    const kinds = new Set();
    const n = eachStep('math', (s, d, seed) => {
      kinds.add(d + ':' + s.kind);
      let hits = 0, hit = null;
      for (let x = 0; x <= 9999; x++) if (mathHolds(s, x)) { hits++; hit = x; }
      assert(hits === 1, `${d} seed ${seed}: "${s.text}" has ${hits} answers`);
      assert(hit === s.answer, `${d} seed ${seed}: "${s.text}" stored answer ${s.answer}, real answer ${hit}`);
      assert(Number.isInteger(s.answer) && s.answer >= 0 && String(s.answer).length <= 5, `${d} seed ${seed}: answer ${s.answer} cannot be typed`);
    });
    return `${n} puzzles, ${kinds.size} kinds`;
  });

  check('Find-it puzzles are well formed (one odd one out, exact differences, targets appear once)', () => {
    const n = eachStep('findit', (s, d, seed) => {
      const where = `${d} seed ${seed} ${s.kind}`;
      assert(s.cells.length === s.cols * s.rows, where + ': wrong cell count');
      assert(s.cols * 44 + (s.cols - 1) * 2 <= 304, where + ': too many columns for a 320px phone');
      assert(s.targets.length > 0 && s.targets.every(t => s.cells[t]), where + ': a target cell is empty');
      if (s.kind === 'hidden') {
        s.targets.forEach((t, i) => {
          assert(s.cells[t].g === s.targetGlyphs[i], where + ': target list does not match the grid');
          assert(s.cells.filter(c => c && c.g === s.cells[t].g).length === 1, where + ': a target picture appears more than once');
        });
      } else if (s.kind === 'odd') {
        const key = c => glyphMatrix(c.g, c.flip).join('/');
        const odd = key(s.cells[s.targets[0]]);
        assert(s.cells.every(c => c), where + ': empty cell');
        assert(s.cells.filter(c => key(c) === odd).length === 1, where + ': the odd one is not unique');
        assert(new Set(s.cells.map(key)).size === 2, where + ': more than two different pictures');
      } else {
        const changed = s.cells.map((c, i) => c.g !== s.left[i].g || c.flip !== s.left[i].flip ? i : -1).filter(i => i >= 0);
        assert(changed.join() === s.targets.join(), where + ': the changed cells are not exactly the targets');
        assert(changed.length === CONFIG.findit[d].diffs, where + ': wrong number of changes');
      }
    });
    return `${n} puzzles`;
  });

  check('Pictures: all 9x9, all different, and every mirrored one really looks different', () => {
    const seen = new Set();
    for (const id of GLYPH_IDS) {
      const m = glyphMatrix(id, false);
      assert(m.length === 9 && m.every(r => r.length === 9), id + ' is not 9x9');
      assert(!seen.has(m.join('/')), id + ' is a duplicate picture');
      seen.add(m.join('/'));
      assert(GLYPHS[id].name, id + ' has no name');
    }
    for (const id of FLIPPABLE) {
      const a = glyphMatrix(id, false), b = glyphMatrix(id, true);
      let diff = 0;
      for (let y = 0; y < 9; y++) for (let x = 0; x < 9; x++) if (a[y][x] !== b[y][x]) diff++;
      assert(diff >= 10, `${id} mirrored differs by only ${diff} pixels`);
    }
    return `${GLYPH_IDS.length} pictures`;
  });

  check('Every find-it target is visible and tappable at phone width (320px, 44px minimum)', () => {
    const stage = document.getElementById('stage');
    let n = 0, smallest = 999;
    for (const d of DIFFS) for (const kind of ['hidden', 'odd', 'diff']) for (let seed = 1; seed <= 25; seed++) {
      const s = genFinditStep(makeRng(seed * 31 + kind.length), d, kind);
      stage.innerHTML = '';
      const v = renderFindit(stage, s);
      const box = stage.getBoundingClientRect();
      for (const t of s.targets) {
        const b = v.cells[t];
        b.scrollIntoView({ block: 'center' });
        const r = b.getBoundingClientRect();
        const where = `${d} ${kind} seed ${seed} cell ${t}`;
        assert(r.width >= 44 && r.height >= 44, `${where}: only ${Math.round(r.width)}x${Math.round(r.height)}px`);
        assert(r.left >= box.left - 0.5 && r.right <= box.right + 0.5, where + ': sticks out of the panel');
        assert(b.querySelector('.glyph') && b.querySelector('.glyph').getBoundingClientRect().width >= 18, where + ': picture not drawn');
        const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        assert(top === b || b.contains(top), where + ': something covers it');
        smallest = Math.min(smallest, r.width, r.height);
        n++;
      }
    }
    stage.innerHTML = '';
    return `${n} targets, smallest ${Math.round(smallest)}px`;
  });

  check('Every riddle answer fits its letter tiles', () => {
    const n = eachStep('riddle', (s, d, seed) => {
      const tiles = s.tiles.slice();
      for (const ch of s.answer) { const i = tiles.indexOf(ch); assert(i >= 0, `${d} seed ${seed}: "${s.answer}" is missing the letter ${ch}`); tiles.splice(i, 1); }
      assert(tiles.every(ch => !s.answer.includes(ch)), `${d} seed ${seed}: a decoy letter is also in "${s.answer}"`);
      assert(tiles.length === CONFIG.riddleDecoys[d], `${d} seed ${seed}: wrong number of decoy tiles`);
      assert(s.tiles.length * 51 <= 3 * 304, `${d} seed ${seed}: too many tiles for three rows on a phone`);
    });
    return `${n} riddles`;
  });

  check('Riddle bank: 60 or more per difficulty, one-word answers, no duplicate ids or answers', () => {
    const notes = [];
    for (const d of DIFFS) {
      const list = bank[d];
      assert(list && list.length >= 60, `${d} has only ${list ? list.length : 0} riddles`);
      assert(new Set(list.map(x => x.id)).size === list.length, d + ': duplicate id');
      assert(new Set(list.map(x => x.a)).size === list.length, d + ': duplicate answer');
      for (const x of list) {
        assert(/^[A-Z]{2,10}$/.test(x.a), `${x.id}: answer "${x.a}" must be one word of 2-10 capital letters`);
        assert(x.q && x.hint, `${x.id}: missing riddle text or hint`);
        assert(!x.q.toUpperCase().includes(x.a) && !x.hint.toUpperCase().split(/[^A-Z]+/).includes(x.a), `${x.id}: the answer is given away in the text`);
      }
      notes.push(`${d}: ${list.length}`);
    }
    return notes.join(', ');
  });

  check('Temple riddles: 15 or more per later temple and difficulty, themed, never clashing with the main bank', () => {
    const ids = new Set();
    for (const d of DIFFS) for (const x of bank[d]) ids.add(x.id);
    let n = 0;
    for (const t of temples.slice(1)) for (const d of DIFFS) {
      const list = bank.temples && bank.temples[t.id] && bank.temples[t.id][d];
      assert(list && list.length >= 15, `${t.id} ${d} has only ${list ? list.length : 0} themed riddles`);
      const baseAnswers = new Set(bank[d].map(x => x.a));
      assert(new Set(list.map(x => x.a)).size === list.length, `${t.id} ${d}: duplicate answer`);
      for (const x of list) {
        assert(!ids.has(x.id), `${x.id}: id used twice`); ids.add(x.id);
        assert(/^[A-Z]{2,10}$/.test(x.a), `${x.id}: answer "${x.a}" must be one word of 2-10 capital letters`);
        assert(!baseAnswers.has(x.a), `${x.id}: "${x.a}" is already an answer in the main ${d} bank`);
        assert(x.q && x.hint, `${x.id}: missing riddle text or hint`);
        assert(!x.q.toUpperCase().includes(x.a) && !x.hint.toUpperCase().split(/[^A-Z]+/).includes(x.a), `${x.id}: the answer is given away in the text`);
        n++;
      }
    }
    return `${n} themed riddles across ${temples.length - 1} temples`;
  });

  check('Each later temple puts its own riddles into its riddle rooms', () => {
    for (const d of DIFFS) for (const run of runs[d]) {
      if (run.temple === temples[0].id) continue;
      const mine = new Set(bank.temples[run.temple][d].map(x => x.id));
      const got = run.rooms.filter(r => r.type === 'riddle').flatMap(r => r.steps).filter(s => mine.has(s.id)).length;
      assert(got >= 2, `${d} seed ${run.seed} in ${run.temple}: only ${got} themed riddles`);
    }
    return 'at least one per riddle room';
  });

  check('No puzzle repeats inside a run', () => {
    for (const d of DIFFS) for (const run of runs[d]) {
      const sigs = [];
      for (const room of run.rooms) if (room.steps) for (const s of room.steps) sigs.push(room.type === 'math' ? s.text : room.type === 'riddle' ? s.id : JSON.stringify(s));
      assert(new Set(sigs).size === sigs.length, `${d} seed ${run.seed}: a puzzle repeats`);
      assert(sigs.length === 2 * (CONFIG.steps.math + CONFIG.steps.findit + CONFIG.steps.riddle), `${d} seed ${run.seed}: wrong number of puzzles`);
    }
    return `${SEEDS * 3} runs`;
  });

  check('The same seed always rebuilds the same run, and different seeds differ', () => {
    for (const d of DIFFS) for (const seed of [1, 77, 4242, 4000000000]) {
      const a = JSON.stringify(buildRun(seed, { difficulty: d, bank, seen: [], ignoreSeen: true }));
      const b = JSON.stringify(buildRun(seed, { difficulty: d, bank, seen: [], ignoreSeen: true }));
      assert(a === b, `${d} seed ${seed} is not repeatable`);
    }
    assert(JSON.stringify(runs.medium[0].rooms) !== JSON.stringify(runs.medium[1].rooms), 'seeds 1 and 2 gave the same run');
    return 'ok';
  });

  check('Riddles are not shown again until the whole bank has been seen', () => {
    const seen = [];
    let runsDone = 0;
    while (true) {
      const run = buildRun(1000 + runsDone, { difficulty: 'medium', bank, temple: 'jungle', seen });
      if (run.resetSeen) break;
      for (const room of run.rooms) if (room.type === 'riddle') for (const s of room.steps) { assert(!seen.includes(s.id), `riddle ${s.id} came back early`); seen.push(s.id); }
      runsDone++;
      assert(runsDone < 100, 'bank never ran out');
    }
    return `${seen.length} riddles over ${runsDone} runs before any repeat`;
  });

  check('Sprint room: every gap can be jumped, with room to land before the next one', () => {
    const k = CONFIG.action.runner;
    for (const d of DIFFS) for (const run of runs[d]) {
      const c = run.rooms.find(r => r.type === 'runner').course;
      const jump = c.speed * 2 * k.jumpV / k.gravity;
      assert(c.gaps.length >= 3, `${d} seed ${run.seed}: only ${c.gaps.length} gaps`);
      c.gaps.forEach((gp, i) => {
        assert(gp.w + 8 <= jump, `${d} seed ${run.seed}: gap of ${gp.w}px but a jump covers ${jump.toFixed(1)}px`);
        if (i) assert(gp.x - (c.gaps[i - 1].x + c.gaps[i - 1].w) >= jump + 6, `${d} seed ${run.seed}: gaps too close together`);
        assert(gp.x >= 100 && gp.x + gp.w <= c.length - 40, `${d} seed ${run.seed}: gap too near the start or the exit`);
      });
    }
    return 'ok';
  });

  check('Rock room: every rock lands inside the room and there is always time to step aside', () => {
    const k = CONFIG.action.dodge;
    for (const d of DIFFS) for (const run of runs[d]) {
      const c = run.rooms.find(r => r.type === 'dodge').course;
      assert(c.rocks.length >= 8, `${d} seed ${run.seed}: too few rocks`);
      assert(c.rocks.every(r => r.x >= 0 && r.x <= 150), `${d} seed ${run.seed}: rock outside the room`);
      assert(k.heroSpeed * c.fall * 0.8 >= 16, `${d}: hero too slow to step out from under a rock`);
    }
    return 'ok';
  });

  check('Temples: five in order, each with a full palette, a twist, a collapse and a tune', () => {
    assert(temples.length === 5, `expected 5 temples, found ${temples.length}`);
    assert(new Set(temples.map(t => t.id)).size === 5, 'duplicate temple id');
    const keys = Object.keys(temples[0].palette);
    const twists = new Set();
    for (const t of temples) {
      assert(t.name && t.twistText, t.id + ': missing name or twist text');
      for (const k of keys) assert(/^#[0-9a-f]{6}$/i.test(t.palette[k] || ''), `${t.id}: palette colour "${k}" is missing`);
      assert(['none', 'monkey', 'ice', 'vents', 'swim'].includes(t.twist), t.id + ': unknown twist ' + t.twist);
      assert(['sun', 'vines', 'icicles', 'lava', 'sea'].includes(t.decor), t.id + ': unknown decor');
      assert(['water', 'vines', 'frost', 'lava', 'dark'].includes(t.collapse), t.id + ': unknown collapse');
      assert(['sun', 'jungle', 'ice', 'volcano', 'sunken'].includes(t.music.tune) && t.music.bpmEnd > t.music.bpmStart, t.id + ': bad music settings');
      twists.add(t.twist);
    }
    assert(temples[0].twist === 'none' && twists.size === 5, 'each temple needs its own twist, and the first has none');
    for (let i = 1; i < temples.length; i++) assert(temples[i].music.bpmStart > temples[i - 1].music.bpmStart && temples[i].music.drive > temples[i - 1].music.drive, temples[i].id + ': music is not more intense than the temple before');
    return temples.map(t => t.id).join(', ');
  });

  check('Explorers: four, each with a different perk, a short description and a picture', () => {
    const ex = CONFIG.explorers;
    assert(ex.length === 4, 'expected 4 explorers');
    assert(new Set(ex.map(e => e.perk)).size === 4, 'two explorers share a perk');
    for (const e of ex) {
      assert(['mathFree', 'noLockout', 'riddleHint', 'actionFree'].includes(e.perk), e.id + ': unknown perk');
      assert(e.perkText.split(' ').length <= 10, e.id + ': perk text is too long for the pick screen');
      const L = EXPLORERS[e.id];
      assert(L, e.id + ': no picture');
      for (const frame of [L.stand, L.walk]) {
        assert(frame.length === HERO.h && frame.every(r => r.length === HERO.w), e.id + ': picture is the wrong size');
        for (const row of frame) for (const ch of row) assert(ch === '.' || L.pal[ch], `${e.id}: colour "${ch}" is not in the palette`);
      }
    }
    assert(new Set(ex.map(e => EXPLORERS[e.id].stand.join('') + JSON.stringify(EXPLORERS[e.id].pal))).size === 4, 'two explorers look the same');
    return ex.map(e => e.name).join(', ');
  });

  check('Daily Dash: two different puzzle rooms then one action room, same for everyone on the same day and difficulty', () => {
    const seen = new Set();
    for (const d of DIFFS) for (let day = 1; day <= 60; day++) {
      const date = '2027-' + String(1 + Math.floor((day - 1) / 28)).padStart(2, '0') + '-' + String(1 + (day - 1) % 28).padStart(2, '0');
      const seed = hashSeed('daily|' + date + '|' + d);
      const a = buildRun(seed, { difficulty: d, bank, mode: 'daily', seen: ['e01', 'm01', 'h01'] });
      const b = buildRun(seed, { difficulty: d, bank, mode: 'daily', seen: [] });
      const strip = run => JSON.stringify(run.rooms);
      assert(strip(a) === strip(b), `${d} ${date}: the daily changes with what this device has seen`);
      const types = a.rooms.map(r => r.type);
      assert(types.length === 3 && ['runner', 'dodge'].includes(types[2]), `${d} ${date}: wrong rooms ${types}`);
      assert(types[0] !== types[1] && types.slice(0, 2).every(t => ['math', 'findit', 'riddle'].includes(t)), `${d} ${date}: wrong puzzle rooms ${types}`);
      a.rooms.slice(0, 2).forEach(room => assert(room.steps.length === CONFIG.daily.steps[room.type], `${d} ${date}: wrong number of steps`));
      seen.add(strip(a));
    }
    assert(seen.size === 180, 'two days or difficulties share the same dash');
    assert(hashSeed('abc') === 0x1a47e90b, 'the date seed is not worked out the same way everywhere');
    return '60 days x 3 difficulties';
  });

  check('Twists are fair: vents can be walked past, ice stops on the tablet, bubbles can be reached, the current can be beaten', () => {
    const V = CONFIG.twists.vents, I = CONFIG.twists.ice, S = CONFIG.twists.swim;
    const crossing = (6 + HERO.w) / CONFIG.heroSpeed;                  // seconds to walk right through a vent
    assert(V.period - V.on >= crossing * 3, 'the vents are not off long enough to walk past');
    assert(V.warn >= 0.3, 'the vents do not give enough warning');
    for (const x of V.xs) assert(x > 20 && x + 6 < DOOR_X - 10 && (x + 6 < PED_STOP - 4 || x > PED_STOP + HERO.w + 4), `vent at ${x} is under the start, the tablet or the door`);
    // ice: tap right on the tablet from the room's start and see where the hero stops
    let x = 8, v = 0, stopped = false;
    for (let i = 0; i < 2000 && !stopped; i++) {
      const dt = 1 / 60, dir = x < PED_STOP ? 1 : 0;
      if (dir) v = Math.min(CONFIG.heroSpeed, v + I.accel * dt);
      else { const f = I.friction * dt; v = v <= f ? 0 : v - f; }
      x += v * dt;
      if (!dir && v === 0) stopped = true;
    }
    assert(stopped && Math.abs(x - PED_STOP) <= I.stopZone, `on ice, a tap on the tablet slides ${(x - PED_STOP).toFixed(1)}px past it (zone is ${I.stopZone}px)`);
    assert(x - PED_STOP >= 3, 'the ice is not slippery enough to notice');
    assert(CONFIG.heroSpeed * S.speedFactor > S.current * 3, 'the current is too strong to swim against');
    for (const d of DIFFS) for (const run of runs[d]) for (const room of run.rooms) {
      assert(room.fx && room.fx.bubbleX >= 12 && room.fx.bubbleX <= DOOR_X - 8, `seed ${run.seed}: bubble out of reach`);
      if (room.steps) assert(room.fx.monkeyStep >= 0 && room.fx.monkeyStep < room.steps.length, `seed ${run.seed}: the monkey has no step to strike on`);
    }
    return `ice slide ${(x - PED_STOP).toFixed(1)}px`;
  });

  const failed = results.filter(r => !r.ok);
  window.__testResults = { passed: results.length - failed.length, failed: failed.length, results };
  const rep = document.getElementById('report');
  rep.innerHTML = `<h1 class="${failed.length ? 'fail' : 'pass'}">${failed.length ? failed.length + ' CHECK(S) FAILED' : 'ALL ' + results.length + ' CHECKS PASSED'}</h1>`;
  for (const r of results) {
    const p = document.createElement('p');
    p.className = r.ok ? 'pass' : 'fail';
    p.textContent = (r.ok ? 'PASS  ' : 'FAIL  ') + r.name + (r.note ? '  (' + r.note + ')' : '');
    rep.append(p);
  }
}
main().catch(e => { window.__testResults = { passed: 0, failed: 1, results: [{ name: 'test runner', ok: false, note: String(e) }] }; document.getElementById('report').textContent = 'Test runner crashed: ' + e; });
