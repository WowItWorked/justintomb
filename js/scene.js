// Draws the temple room on the 160x72 pixel scene, plus each temple's decorations and the way it falls apart.
import { drawSprite, IDOL, MONKEY } from './sprites.js';

export const W = 160, H = 72, FLOOR_Y = 58;
export const PED_STOP = 62;   // where the hero stands to use the tablet
export const DOOR_X = 136;    // walking past this (door open) leaves the room

let cur = { decor: 'sun', collapse: 'water' };
export function setTemple(t) { cur = { decor: (t && t.decor) || 'sun', collapse: (t && t.collapse) || 'water' }; }

const ICONS = {
  math:   ['..#..', '..#..', '#####', '..#..', '..#..'],
  findit: ['.###.', '#...#', '#.#.#', '#...#', '.###.'],
  riddle: ['.###.', '#...#', '...#.', '..#..', '.....', '..#..'],
  done:   ['.....', '....#', '...#.', '#.#..', '.#...']
};

function decor(ctx, p, t, scroll) {
  const s = Math.floor(scroll) % 176;
  const wrap = x => ((x - s) % 176 + 176) % 176 - 8;
  if (cur.decor === 'sun') {
    for (const bx of [8, 96]) {
      const x = wrap(bx + 56);
      ctx.fillStyle = p.wallDark; ctx.fillRect(x + 2, 11, 6, 10); ctx.fillRect(x, 13, 10, 6);
      ctx.fillStyle = p.trim; ctx.fillRect(x + 3, 13, 4, 6); ctx.fillRect(x + 2, 14, 6, 4);
    }
  } else if (cur.decor === 'vines') {
    for (let i = 0; i < 11; i++) {
      const x = wrap(i * 16 + (i * 7) % 5), len = 5 + (i * 13) % 17;
      ctx.fillStyle = p.accentDark; ctx.fillRect(x, 6, 1, len);
      ctx.fillStyle = p.accent;
      for (let y = 8; y < 6 + len; y += 4) ctx.fillRect(x + ((y >> 2) % 2 ? 1 : -1), y, 1, 2);
    }
  } else if (cur.decor === 'icicles') {
    for (let i = 0; i < 11; i++) {
      const x = wrap(i * 16 + (i * 5) % 7), len = 3 + (i * 7) % 6;
      ctx.fillStyle = p.accentDark; ctx.fillRect(x, 6, 3, Math.ceil(len / 2));
      ctx.fillStyle = p.accent; ctx.fillRect(x + 1, 6, 1, len);
    }
    ctx.fillStyle = p.accent;
    for (let i = 0; i < 9; i++) ctx.fillRect(wrap(i * 19 + 3), 26 + (i * 11) % 22, 1, 1);
  } else if (cur.decor === 'lava') {
    const glow = Math.floor(t * 4) % 2;
    for (let i = 0; i < 6; i++) {
      const x = wrap(i * 29 + 9);
      ctx.fillStyle = glow ? p.accent : p.accentDark;
      ctx.fillRect(x, 50, 1, 4); ctx.fillRect(x + 1, 46, 1, 4); ctx.fillRect(x - 1, 54, 1, 4); ctx.fillRect(x + 2, 43, 1, 3);
    }
  } else if (cur.decor === 'sea') {
    for (let i = 0; i < 7; i++) {
      const x = wrap(i * 25 + 5), sway = Math.floor(t * 2 + i) % 2;
      ctx.fillStyle = p.accentDark;
      for (let y = 0; y < 12 + (i * 5) % 8; y += 2) ctx.fillRect(x + ((y >> 1) + sway) % 2, FLOOR_Y - 2 - y, 1, 2);
    }
    ctx.fillStyle = p.accent;
    for (let i = 0; i < 5; i++) { const x = wrap(i * 37 + 20); ctx.fillRect(x, 14 + (i * 9) % 20, 2, 1); ctx.fillRect(x + 1, 15 + (i * 9) % 20, 2, 1); }
  }
}

export function drawWall(ctx, p, scroll = 0, t = 0) {
  ctx.fillStyle = p.wall; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = p.wallDark;
  const s = Math.floor(scroll) % 16;
  for (let y = 6, row = 0; y < FLOOR_Y; y += 8, row++) {
    ctx.fillRect(0, y, W, 1);
    for (let x = (row % 2 ? 0 : 8) - s; x < W; x += 16) ctx.fillRect(x, y, 1, 8);
  }
  decor(ctx, p, t, scroll);
  ctx.fillStyle = p.trim; ctx.fillRect(0, 0, W, 5);
  ctx.fillStyle = p.trimDark;
  for (let x = -(Math.floor(scroll) % 8); x < W; x += 8) { ctx.fillRect(x + 1, 1, 2, 1); ctx.fillRect(x + 3, 2, 2, 1); ctx.fillRect(x + 5, 3, 2, 1); }
  ctx.fillRect(0, 5, W, 1);
}

export function drawFloor(ctx, p, scroll = 0) {
  ctx.fillStyle = p.floor; ctx.fillRect(0, FLOOR_Y, W, H - FLOOR_Y);
  ctx.fillStyle = p.floorLight; ctx.fillRect(0, FLOOR_Y, W, 1);
  ctx.fillStyle = p.floorDark; ctx.fillRect(0, FLOOR_Y + 7, W, 1);
  for (let x = 4 - (Math.floor(scroll) % 20); x < W; x += 20) ctx.fillRect(x, FLOOR_Y + 1, 1, H - FLOOR_Y);
}

function torch(ctx, p, x, t) {
  ctx.fillStyle = p.trimDark; ctx.fillRect(x, 24, 3, 6); ctx.fillRect(x - 1, 23, 5, 1);
  const f = Math.floor(t * 6 + x) % 2;
  ctx.fillStyle = p.flame; ctx.fillRect(x - 1, 18 + f, 5, 5 - f); ctx.fillRect(x, 16 + f, 3, 2);
  ctx.fillStyle = p.flameHot; ctx.fillRect(x, 20, 3, 3); ctx.fillRect(x + 1, 18 + f, 1, 2);
}

function pillar(ctx, p, x) {
  ctx.fillStyle = p.pillar; ctx.fillRect(x, 6, 8, FLOOR_Y - 6);
  ctx.fillStyle = p.pillarDark; ctx.fillRect(x + 6, 6, 2, FLOOR_Y - 6); ctx.fillRect(x - 1, 6, 10, 2); ctx.fillRect(x - 1, FLOOR_Y - 3, 10, 3);
}

export function drawDoor(ctx, p, x, open) {
  ctx.fillStyle = p.trimDark; ctx.fillRect(x, 26, 20, 32);
  ctx.fillStyle = p.trim; ctx.fillRect(x + 1, 27, 18, 31);
  ctx.fillStyle = '#000'; ctx.fillRect(x + 3, 30, 14, 28);
  const h = Math.round(28 * (1 - open));
  if (h > 0) {
    ctx.fillStyle = p.door; ctx.fillRect(x + 3, 30, 14, h);
    ctx.fillStyle = p.doorDark;
    ctx.fillRect(x + 3, 30 + h - 1, 14, 1);
    if (h > 14) { ctx.fillRect(x + 8, 36, 4, 1); ctx.fillRect(x + 7, 37, 6, 2); ctx.fillRect(x + 8, 39, 4, 1); }
  }
}

function icon(ctx, rows, color, x, y) {
  ctx.fillStyle = color;
  rows.forEach((row, r) => { for (let c = 0; c < row.length; c++) if (row[c] === '#') ctx.fillRect(x + c, y + r, 1, 1); });
}

// o: { pal, type, solved, doorOpen }
export function drawRoom(ctx, t, o) {
  const p = o.pal;
  drawWall(ctx, p, 0, t);
  pillar(ctx, p, 22); pillar(ctx, p, 116);
  torch(ctx, p, 46, t); torch(ctx, p, 104, t);
  drawFloor(ctx, p);
  if (o.type !== 'title') drawDoor(ctx, p, DOOR_X + 2, o.doorOpen || 0);

  // pedestal
  ctx.fillStyle = p.stone; ctx.fillRect(74, 52, 16, 6); ctx.fillRect(77, 48, 10, 4);
  ctx.fillStyle = p.stoneDark; ctx.fillRect(74, 56, 16, 2); ctx.fillRect(85, 48, 2, 4);
  if (o.type === 'treasure' || o.type === 'title') {
    if (!o.solved) {
      drawSprite(ctx, IDOL.rows, IDOL.pal, 78, 40, false);
      if (Math.floor(t * 3) % 2) { ctx.fillStyle = '#fff'; ctx.fillRect(76, 38, 1, 1); ctx.fillRect(88, 42, 1, 1); ctx.fillRect(82, 36, 1, 1); }
    }
  } else {
    ctx.fillStyle = p.stoneDark; ctx.fillRect(75, 33, 14, 15);
    ctx.fillStyle = o.solved ? p.ok : p.tablet; ctx.fillRect(76, 34, 12, 13);
    icon(ctx, o.solved ? ICONS.done : ICONS[o.type], p.ink, 79, 38);
  }
}

// ---------------------------------------------------------------- temple twists
// A lava vent in the floor. state: 'off', 'warn' (about to fire) or 'on'.
export function drawVent(ctx, p, x, state, t) {
  ctx.fillStyle = p.pit; ctx.fillRect(x - 1, FLOOR_Y, 8, 2);
  ctx.fillStyle = state === 'off' ? p.accentDark : p.liquidLight; ctx.fillRect(x, FLOOR_Y, 6, 1);
  if (state === 'warn') { ctx.fillStyle = p.accent; ctx.fillRect(x + 1 + Math.floor(t * 10) % 3, FLOOR_Y - 3, 2, 3); }
  if (state === 'on') {
    const f = Math.floor(t * 12) % 2;
    ctx.fillStyle = p.liquid; ctx.fillRect(x, FLOOR_Y - 26 + f * 2, 6, 26 - f * 2);
    ctx.fillStyle = p.liquidLight; ctx.fillRect(x + 2, FLOOR_Y - 22 + f * 3, 2, 22 - f * 3);
    ctx.fillStyle = p.accent; ctx.fillRect(x - 1, FLOOR_Y - 28 + f, 2, 2); ctx.fillRect(x + 5, FLOOR_Y - 30 + f * 2, 2, 2);
  }
}

export function drawBubble(ctx, x, y) {
  x = Math.round(x); y = Math.round(y);
  ctx.fillStyle = '#e8ffff';
  ctx.fillRect(x - 2, y - 3, 4, 1); ctx.fillRect(x - 2, y + 2, 4, 1); ctx.fillRect(x - 3, y - 2, 1, 4); ctx.fillRect(x + 2, y - 2, 1, 4);
  ctx.fillRect(x - 1, y - 1, 1, 1);
}

// The monkey hangs from the ceiling on a vine, holding what it stole.
export function drawMonkey(ctx, p, x, t, still) {
  const sway = still ? 0 : Math.round(Math.sin(t * 5) * 2);
  ctx.fillStyle = p.accentDark; ctx.fillRect(x + 4 + sway, 5, 1, 9);
  drawSprite(ctx, MONKEY.rows, MONKEY.pal, x + sway, 13, false);
  ctx.fillStyle = '#fff'; ctx.fillRect(x + sway - 3, 19, 4, 4);
  ctx.fillStyle = p.ink; ctx.fillRect(x + sway - 2, 20, 2, 2);
}

// ---------------------------------------------------------------- the temple falling apart
// Cracks are worked out once so they stay put from frame to frame.
const CRACKS = [];
for (let i = 0; i < 9; i++) {
  let x = 12 + (i * 53) % 140, y = 8 + (i * 17) % 20;
  const pts = [];
  for (let k = 0; k < 9 + (i * 3) % 6; k++) { pts.push([x, y]); y += 1; x += ((i + k) * 7) % 3 - 1; }
  CRACKS.push(pts);
}

// o: { pal, level 0-1 (how much of the clock is gone), rise 0-1 (how far the flood has come), action (keep the play area clear), still (reduced motion) }
export function drawCollapse(ctx, t, o) {
  const p = o.pal, kind = cur.collapse, rise = Math.max(0, Math.min(1, o.rise));
  // cracks spread across the walls in every temple
  const n = Math.min(CRACKS.length, Math.floor(o.level * (CRACKS.length + 1)));
  ctx.fillStyle = p.pit;
  for (let i = 0; i < n; i++) for (const [x, y] of CRACKS[i]) ctx.fillRect(x, y, 1, 1);
  // grit falls from the ceiling, faster and faster
  if (!o.still && o.level > 0.12) {
    ctx.fillStyle = p.dust;
    const count = Math.ceil(o.level * 7);
    for (let i = 0; i < count; i++) ctx.fillRect((i * 53 + 17) % W, (t * (26 + i * 9) + i * 31) % FLOOR_Y, 1, 2);
  }
  if (rise <= 0) return;

  if (kind === 'water' || kind === 'lava') {
    // In the action rooms the flood stays low so pits and shadows are never hidden.
    const h = Math.round(rise * (o.action ? 6 : 22));
    if (h <= 0) return;
    const y0 = H - h;
    ctx.globalAlpha = 0.6; ctx.fillStyle = p.liquid; ctx.fillRect(0, y0 + 1, W, h); ctx.globalAlpha = 1;
    ctx.fillStyle = p.liquidLight;
    const ph = o.still ? 0 : Math.floor(t * 3);
    for (let x = 0; x < W; x += 4) ctx.fillRect(x, y0 + ((ph + (x >> 2)) % 2), 4, 1);
    if (kind === 'lava' && !o.still) for (let i = 0; i < 4; i++) ctx.fillRect((i * 41 + Math.floor(t * 2) * 13) % W, y0 + 3 + (i % 2) * 2, 2, 1);
  } else if (kind === 'vines') {
    for (let i = 0; i < 13; i++) {
      const x = i * 13 + 3, len = Math.round(rise * (o.action ? 10 : 18 + (i * 11) % 30));
      ctx.fillStyle = p.accentDark; ctx.fillRect(x, 6, 2, len);
      ctx.fillStyle = p.accent;
      for (let y = 8; y < 6 + len; y += 3) ctx.fillRect(x + ((y / 3 | 0) % 2 ? 2 : -1), y, 1, 2);
    }
    if (!o.action) for (let i = 0; i < 5; i++) {
      const len = Math.round(rise * (10 + (i * 7) % 22)), y = 14 + i * 9;
      ctx.fillStyle = p.accentDark; ctx.fillRect(i % 2 ? W - len : 0, y, len, 2);
      ctx.fillStyle = p.accent; ctx.fillRect(i % 2 ? W - len : Math.max(0, len - 2), y - 1, 2, 1);
    }
  } else if (kind === 'frost') {
    for (let i = 0; i < 14; i++) {
      const x = i * 12 + 2, len = Math.round(rise * (o.action ? 6 : 6 + (i * 5) % 14));
      ctx.fillStyle = p.accentDark; ctx.fillRect(x, 6, 3, Math.ceil(len / 2));
      ctx.fillStyle = p.accent; ctx.fillRect(x + 1, 6, 1, len);
    }
    const w = Math.round(rise * (o.action ? 8 : 30));
    ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 0.55;
    for (let y = 6; y < H; y += 2) for (let x = y % 4 ? 0 : 1; x < w - ((y * 7) % 9); x += 2) { ctx.fillRect(x, y, 1, 1); ctx.fillRect(W - 1 - x, y, 1, 1); }
    ctx.globalAlpha = 1;
  } else if (kind === 'dark') {
    // the glass cracks, water sprays in and the lights go out from the edges
    ctx.fillStyle = p.liquidLight;
    for (let i = 0; i < n; i++) { const [x, y] = CRACKS[i][CRACKS[i].length - 1]; ctx.fillRect(x, y, 1, Math.round(rise * (o.action ? 4 : 14))); }
    ctx.fillStyle = p.liquid;
    const bands = o.action ? 2 : 4, w = rise * (o.action ? 5 : 11);
    for (let b = 0; b < bands; b++) {
      ctx.globalAlpha = 0.16 + rise * 0.1;
      const inset = Math.round(w * (bands - b));
      ctx.fillRect(0, 0, inset, H); ctx.fillRect(W - inset, 0, inset, H);
      if (!o.action) { ctx.fillRect(0, 0, W, Math.round(inset / 3)); ctx.fillRect(0, H - Math.round(inset / 3), W, Math.round(inset / 3)); }
    }
    ctx.globalAlpha = 1;
  }
}

// The cave-in: cartoon rubble piles up from the floor with puffs of dust.
export function drawCaveIn(ctx, t, p) {
  for (let i = 0; i < 20; i++) {
    const delay = ((i * 7) % 5) * 0.12;
    const h = Math.max(0, Math.min(H, (t - delay) * 55));
    const x = i * 8;
    ctx.fillStyle = i % 2 ? p.rock : p.rockDark; ctx.fillRect(x, H - h, 8, h);
    ctx.fillStyle = p.rockLight; ctx.fillRect(x, H - h, 8, 1);
    const fy = ((t * 90 + i * 23) % 90) - 10;
    if (fy < H - h) { ctx.fillStyle = p.rock; ctx.fillRect(x + 2, fy, 4, 4); ctx.fillStyle = p.rockLight; ctx.fillRect(x + 2, fy, 4, 1); }
    if (h > 0 && h < H) { ctx.fillStyle = p.dust; ctx.fillRect(x + ((i * 3) % 5), H - h - 3 - ((t * 20 + i * 5) % 6), 3, 2); }
  }
}
