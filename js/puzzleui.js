// The three puzzle screens. Each mount function returns { key(event), hint(), steal() }.
// steal() is for the jungle monkey: it takes one thing the player needs and returns { label, restore() }, or null.
// api: { solved(), wrong(), sfx(name), lockMs() }
import { glyphURL, GLYPHS } from './sprites.js';

const el = (tag, cls, txt) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt != null) e.textContent = txt;
  return e;
};
const reshake = node => { node.classList.remove('shake'); void node.offsetWidth; node.classList.add('shake'); };

// ---------------------------------------------------------------- Math
export function mountMath(body, step, api) {
  let val = '', level = 0, stolen = null;
  const btns = {};
  const q = el('div', 'q', step.text), ans = el('div', 'ans', '_'), hint = el('div', 'hintline'), pad = el('div', 'keypad');
  body.append(q, ans, hint, pad);
  const show = () => { ans.textContent = val || '_'; };
  function submit() {
    if (!val) return;
    if (Number(val) === step.answer) { api.solved(); return; }
    val = ''; show(); reshake(ans); api.wrong();
  }
  function press(k) {
    if (k === stolen) return;
    if (k === 'OK') { submit(); return; }
    if (k === '⌫') val = val.slice(0, -1);
    else if (val.length < 5) val += k;
    api.sfx('tile'); show();
  }
  for (const k of ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', 'OK']) {
    const b = el('button', 'btn key' + (k === 'OK' ? ' ok' : ''), k);
    b.type = 'button';
    if (k === '⌫') b.setAttribute('aria-label', 'Delete');
    b.addEventListener('click', () => press(k));
    btns[k] = b;
    pad.append(b);
  }
  return {
    key(e) {
      if (/^[0-9]$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') press('⌫');
      else if (e.key === 'Enter') press('OK');
      else return false;
      return true;
    },
    steal() {
      const digits = String(step.answer).split('');
      const d = digits[Math.floor(Math.random() * digits.length)];
      stolen = d; btns[d].disabled = true; btns[d].textContent = '?';
      return { label: 'THE ' + d + ' KEY', restore() { stolen = null; btns[d].disabled = false; btns[d].textContent = d; } };
    },
    hint() {
      if (level >= 3) return false;
      level++;
      const a = step.answer, lo = a - (a % 5);
      hint.textContent = level === 1 ? step.tip : level === 2 ? `It is somewhere from ${lo} to ${lo + 4}.` : `The answer is ${a}. Press OK.`;
      if (level === 3) { val = String(a); show(); }
      return true;
    }
  };
}

// ---------------------------------------------------------------- Find-it
function cellEl(c, tag) {
  const b = el(tag, 'fcell');
  if (c) {
    const i = el('span', 'glyph');
    i.style.backgroundImage = `url(${glyphURL(c.g, c.flip)})`;
    b.append(i);
    b.setAttribute('aria-label', GLYPHS[c.g].name + (c.flip ? ', facing the other way' : ''));
  } else b.setAttribute('aria-label', 'empty');
  return b;
}

// Draws a find-it step. Exported so the automated checks measure the very same layout the game uses.
export function renderFindit(body, step) {
  const wrap = el('div', 'findit ' + step.kind);
  const info = el('div', 'finfo');
  if (step.kind === 'hidden') {
    info.append(el('span', null, 'FIND:'));
    step.targetGlyphs.forEach((g, i) => {
      const t = el('span', 'ftarget');
      t.dataset.cell = step.targets[i];
      const ic = el('span', 'glyph small');
      ic.style.backgroundImage = `url(${glyphURL(g, false)})`;
      t.append(ic, el('span', null, GLYPHS[g].name));
      info.append(t);
    });
  } else if (step.kind === 'odd') info.textContent = 'Tap the ODD ONE OUT.';
  else info.textContent = `Tap the ${step.targets.length} changes in the BOTTOM picture.`;
  wrap.append(info);
  const cols = `repeat(${step.cols}, 1fr)`, maxW = `calc(${step.cols} * var(--cellw, 68px))`;
  if (step.kind === 'diff') {
    const ref = el('div', 'fgrid ref');
    ref.style.gridTemplateColumns = cols; ref.style.maxWidth = maxW;
    step.left.forEach(c => ref.append(cellEl(c, 'div')));
    wrap.append(ref, el('div', 'fsep', '▼ something changed ▼'));
  }
  const grid = el('div', 'fgrid');
  grid.style.gridTemplateColumns = cols; grid.style.maxWidth = maxW;
  const cells = step.cells.map(c => { const b = cellEl(c, 'button'); b.type = 'button'; grid.append(b); return b; });
  wrap.append(grid);
  body.append(wrap);
  return { wrap, info, grid, cells };
}

export function mountFindit(body, step, api) {
  const v = renderFindit(body, step);
  const hint = el('div', 'hintline');
  body.append(hint);
  const remaining = new Set(step.targets);
  let locked = false, level = 0;
  const clearMarks = () => v.cells.forEach(c => c.classList.remove('dim', 'reveal'));
  v.cells.forEach((b, i) => b.addEventListener('click', () => {
    if (locked || b.classList.contains('found') || b.classList.contains('stolen')) return;
    if (remaining.has(i)) {
      remaining.delete(i);
      b.classList.add('found');
      clearMarks(); level = 0; hint.textContent = '';
      const t = v.info.querySelector(`[data-cell="${i}"]`);
      if (t) t.classList.add('done');
      if (!remaining.size) api.solved(); else api.sfx('ok');
    } else {
      api.sfx('wrong');
      const ms = api.lockMs();
      if (ms > 0) {
        locked = true; v.grid.classList.add('locked');
        setTimeout(() => { locked = false; v.grid.classList.remove('locked'); }, ms);
      }
    }
  }));
  return {
    key() { return false; },
    steal() {
      if (!remaining.size) return null;
      const list = [...remaining], b = v.cells[list[Math.floor(Math.random() * list.length)]];
      b.classList.add('stolen');
      return { label: 'A PICTURE', restore() { b.classList.remove('stolen'); } };
    },
    hint() {
      if (level >= 3 || !remaining.size) return false;
      level++;
      const t = [...remaining][0], tc = t % step.cols, tr = Math.floor(t / step.cols);
      clearMarks();
      v.cells.forEach((c, i) => {
        const cc = i % step.cols, cr = Math.floor(i / step.cols);
        const keep = level === 1 ? (cc < step.cols / 2) === (tc < step.cols / 2)
          : level === 2 ? Math.abs(cc - tc) <= 1 && Math.abs(cr - tr) <= 1
          : i === t;
        if (!keep) c.classList.add('dim');
        if (level === 3 && i === t) c.classList.add('reveal');
      });
      hint.textContent = level === 1 ? 'Look in the brighter half.' : level === 2 ? 'It is in this small patch.' : 'There it is! Tap the framed one.';
      return true;
    }
  };
}

// ---------------------------------------------------------------- Riddles
export function mountRiddle(body, step, api) {
  const A = step.answer;
  const q = el('div', 'q riddle', step.text), slotsEl = el('div', 'slots'), hint = el('div', 'hintline'), tray = el('div', 'tray');
  const row = el('div', 'rrow'), back = el('button', 'btn', '⌫ UNDO');
  back.type = 'button';
  row.append(back);
  body.append(q, slotsEl, hint, tray, row);
  slotsEl.setAttribute('aria-label', `${A.length} letter answer`);
  const tiles = step.tiles.map(ch => ({ ch, used: false, gone: false, stolen: false, btn: null }));
  let slots = [], locked = 0, level = 0, busy = false;

  function render() {
    slotsEl.innerHTML = '';
    for (let i = 0; i < A.length; i++) slotsEl.append(el('span', 'slot' + (i < locked ? ' lock' : ''), slots[i] != null ? tiles[slots[i]].ch : ''));
    tiles.forEach(t => { t.btn.disabled = t.used || t.gone || t.stolen; t.btn.classList.toggle('gone', t.gone); t.btn.classList.toggle('stolen', t.stolen); t.btn.textContent = t.stolen ? '?' : t.ch; });
  }
  function press(i) {
    const t = tiles[i];
    if (busy || t.used || t.gone || t.stolen || slots.length >= A.length) return;
    t.used = true; slots.push(i); api.sfx('tile'); render();
    if (slots.length === A.length) check();
  }
  function undo() {
    if (busy || slots.length <= locked) return;
    tiles[slots.pop()].used = false; render();
  }
  function check() {
    busy = true;
    if (slots.map(i => tiles[i].ch).join('') === A) { api.solved(); return; }
    api.sfx('wrong'); reshake(slotsEl);
    setTimeout(() => {
      while (slots.length > locked) tiles[slots.pop()].used = false;
      busy = false; render();
    }, 500);
  }
  // Put the first n letters of the answer into the slots and fix them there.
  function place(n) {
    slots.forEach(i => { tiles[i].used = false; });
    slots = [];
    for (let k = 0; k < n; k++) {
      const i = tiles.findIndex(t => !t.used && !t.gone && t.ch === A[k]);
      tiles[i].used = true; slots.push(i);
    }
    locked = n;
  }
  tiles.forEach((t, i) => {
    t.btn = el('button', 'btn tile', t.ch);
    t.btn.type = 'button';
    t.btn.addEventListener('click', () => press(i));
    tray.append(t.btn);
  });
  back.addEventListener('click', undo);
  render();

  return {
    key(e) {
      if (/^[a-zA-Z]$/.test(e.key)) {
        const ch = e.key.toUpperCase();
        const i = tiles.findIndex(t => !t.used && !t.gone && !t.stolen && t.ch === ch);
        if (i >= 0) press(i);
        return true;
      }
      if (e.key === 'Backspace') { undo(); return true; }
      return false;
    },
    steal() {
      const list = tiles.filter(t => !t.used && !t.gone && A.includes(t.ch));
      if (busy || !list.length) return null;
      const t = list[Math.floor(Math.random() * list.length)];
      t.stolen = true; render();
      return { label: 'A LETTER', restore() { t.stolen = false; render(); } };
    },
    hint() {
      if (level >= 3 || busy) return false;
      level++;
      if (level === 1) hint.textContent = 'Clue: ' + step.hint;
      else if (level === 2) {
        const need = {};
        for (const ch of A) need[ch] = (need[ch] || 0) + 1;
        tiles.forEach(t => { if (need[t.ch] > 0) need[t.ch]--; else t.gone = true; });
        place(1);
        hint.textContent = 'Extra letters are gone and the first letter is in place.';
        render();
      } else {
        place(A.length); render();
        busy = true;
        hint.textContent = 'The answer is ' + A + '.';
        setTimeout(() => api.solved(), 900);
      }
      return true;
    }
  };
}
