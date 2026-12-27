// All pixel art is drawn by hand here as text grids. Nothing is copied or traced.

// ---- Find-it pictures: 9x9, one colour each. Shapes differ, so colour is never the only clue.
export const GLYPHS = {
  key:     { name: 'KEY',     color: '#f0c040', rows: ['.........', '.###.....', '#...#....', '#...#####', '#...#.#.#', '.###.....', '.........', '.........', '.........'] },
  urn:     { name: 'URN',     color: '#e08850', rows: ['..#####..', '...###...', '..#####..', '.#######.', '#########', '#########', '.#######.', '..#####..', '.#######.'] },
  coin:    { name: 'COIN',    color: '#f8d038', rows: ['..#####..', '.#.....#.', '#..###..#', '#.#####.#', '#.#####.#', '#.#####.#', '#..###..#', '.#.....#.', '..#####..'] },
  gem:     { name: 'GEM',     color: '#60d8f0', rows: ['.........', '..#####..', '.#.#.#.#.', '#########', '.#.....#.', '..#...#..', '...#.#...', '....#....', '.........'] },
  torch:   { name: 'TORCH',   color: '#f88020', rows: ['....#....', '...###...', '..#####..', '..##.##..', '...###...', '.#######.', '...###...', '...###...', '...###...'] },
  snake:   { name: 'SNAKE',   color: '#70d060', rows: ['.###.....', '#.###....', '####.....', '..##.....', '..###....', '...####..', '.....###.', '#....###.', '.######..'] },
  beetle:  { name: 'BEETLE',  color: '#58b0a0', rows: ['#.#...#.#', '.#.###.#.', '..#####..', '#########', '..#####..', '#########', '..#####..', '.#.###.#.', '#.......#'] },
  sun:     { name: 'SUN',     color: '#f8e060', rows: ['#...#...#', '.#.....#.', '...###...', '..#####..', '#.#####.#', '..#####..', '...###...', '.#.....#.', '#...#...#'] },
  moon:    { name: 'MOON',    color: '#d0d8f0', rows: ['...####..', '.###.....', '.##......', '###......', '###......', '###......', '.##......', '.###.....', '...####..'] },
  fish:    { name: 'FISH',    color: '#70a8f8', rows: ['.........', '..###...#', '.#####.##', '##.######', '#########', '.#####.##', '..###...#', '.........', '.........'] },
  bird:    { name: 'BIRD',    color: '#f07878', rows: ['.........', '.##......', '####.....', '.#####..#', '..######.', '..#####..', '...###...', '...#.#...', '..##.##..'] },
  arrow:   { name: 'ARROW',   color: '#f0f0f0', rows: ['.........', '.....#...', '.....##..', '########.', '#########', '########.', '.....##..', '.....#...', '.........'] },
  mask:    { name: 'MASK',    color: '#d8a0e8', rows: ['.#######.', '#########', '#..###..#', '#..###..#', '#########', '#########', '##.....##', '.#######.', '..#####..'] },
  pyramid: { name: 'PYRAMID', color: '#e8c878', rows: ['....#....', '...###...', '...#.#...', '..#####..', '..#.#.#..', '.#######.', '.#.#.#.#.', '#########', '.........'] },
  boot:    { name: 'BOOT',    color: '#c08050', rows: ['.###.....', '.###.....', '.###.....', '.###.....', '.####....', '.######..', '.########', '.########', '.........'] },
  flag:    { name: 'FLAG',    color: '#f05858', rows: ['#######..', '#######..', '#######..', '#######..', '#........', '#........', '#........', '#........', '###......'] },
  jug:     { name: 'JUG',     color: '#b8c060', rows: ['.####....', '..##.....', '.####.##.', '######..#', '######..#', '######.#.', '######...', '.####....', '.####....'] }
};
export const GLYPH_IDS = Object.keys(GLYPHS);

// Pictures that look clearly different when mirrored (used for "odd one out").
export const FLIPPABLE = ['key', 'snake', 'moon', 'fish', 'bird', 'arrow', 'boot', 'flag', 'jug'];

export function glyphMatrix(id, flip) {
  const rows = GLYPHS[id].rows;
  return flip ? rows.map(r => r.split('').reverse().join('')) : rows.slice();
}

const urlCache = {};
export function glyphURL(id, flip) {
  const k = id + (flip ? '~' : '');
  if (urlCache[k]) return urlCache[k];
  const c = document.createElement('canvas');
  c.width = 9; c.height = 9;
  const x = c.getContext('2d');
  x.fillStyle = GLYPHS[id].color;
  glyphMatrix(id, flip).forEach((row, y) => { for (let i = 0; i < 9; i++) if (row[i] === '#') x.fillRect(i, y, 1, 1); });
  return (urlCache[k] = c.toDataURL());
}

// ---- Generic sprite drawing: rows of palette letters, '.' is see-through.
export function drawSprite(ctx, rows, pal, x, y, flip) {
  x = Math.round(x); y = Math.round(y);
  const w = rows[0].length;
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    for (let c = 0; c < w; c++) {
      const ch = row[c];
      if (ch === '.') continue;
      ctx.fillStyle = pal[ch];
      ctx.fillRect(x + (flip ? w - 1 - c : c), y + r, 1, 1);
    }
  }
}

// ---- The four explorers. Each is 10 wide and 14 tall, facing right: a head of their own on a shared body.
export const HERO = { w: 10, h: 14 };
const BODY = ['..rrrrrr..', '.bbtttt...', '.bbttttss.', '.bbtttt...', '..tttttt..'];
const LEGS_STAND = ['..pp..pp..', '..pp..pp..', '..pp..pp..', '..kkk.kkk.'];
const LEGS_WALK = ['...pppp...', '...pppp...', '...pppp...', '...kkkk...'];
const explorer = (head, pal) => ({ pal, stand: head.concat(BODY, LEGS_STAND), walk: head.concat(BODY, LEGS_WALK) });
export const EXPLORERS = {
  // Dot: pith helmet, red scarf, teal jacket
  dot: explorer(['...hhhh...', '..hhhhhh..', '.dddddddd.', '..ssssse..', '..ssssss..'],
    { h: '#f8f8e8', d: '#705028', s: '#f0b080', e: '#202020', r: '#e04040', t: '#108888', b: '#603818', p: '#e8d8a0', k: '#402010' }),
  // Rafi: green bandana with a knot at the back, yellow scarf, rust jacket
  rafi: explorer(['..........', '..hhhhhh..', 'hhhhhhhh..', 'h.ssssse..', '..ssssss..'],
    { h: '#40b048', s: '#c68850', e: '#202020', r: '#f0c040', t: '#a04828', b: '#384858', p: '#d8d0b8', k: '#302018' }),
  // Quill: cloud of white hair, round glasses, purple coat
  quill: explorer(['..hhhhh...', '.hhhhhhh..', '.hhsssss..', '.hsssgeg..', '.hssssss..'],
    { h: '#f0f0f8', g: '#60d8f0', s: '#f0c8a8', e: '#202020', r: '#b080f0', t: '#584878', b: '#806040', p: '#c8c0d8', k: '#302038' }),
  // Juno: orange cap with a long brim, ponytail, yellow jacket
  juno: explorer(['...hhhh...', '..hhhhhh..', '..hhhhhhhh', 'd.ssssse..', '.dssssss..'],
    { h: '#f08020', d: '#301808', s: '#8a5a3c', e: '#181010', r: '#58c8f0', t: '#e8c020', b: '#c04040', p: '#404868', k: '#181820' })
};
let look = EXPLORERS.dot;
export function setHeroLook(id) { look = EXPLORERS[id] || EXPLORERS.dot; }

// id is optional: without it, the explorer picked for the run is drawn.
export function drawHero(ctx, x, y, facing, walkTime, id) {
  const L = (id && EXPLORERS[id]) || look;
  const frame = walkTime != null && Math.floor(walkTime * 8) % 2 ? L.walk : L.stand;
  drawSprite(ctx, frame, L.pal, x, y, facing < 0);
}

// ---- The jungle temple's monkey.
export const MONKEY = {
  pal: { b: '#8a5a2c', s: '#e8c090', e: '#201008', m: '#a03030' },
  rows: ['..bbbbb...', '.bbbbbbb..', 'sbsssssbs.', '.bsesesb..', '.bsssssb..', '..bsmsb...', '.bbbbbbb.b', 'bbbbbbbbbb', '.bb...bb.b', '.ss...ss..']
};

// ---- The golden frog idol (the treasure).
export const IDOL = {
  pal: { g: '#f8d038', o: '#402818', d: '#a87808' },
  rows: ['.gg..gg.', 'gogggogg', 'gggggggg', '.gggggg.', '..dggd..', '.gggggg.', 'gggggggg', 'gg.gg.gg']
};

// ---- A falling rock.
export const ROCK = {
  pal: { r: '#807870', l: '#a8a098', d: '#585048' },
  rows: ['..llll....', '.llrrrrr..', 'llrrrrrrr.', 'lrrrrrrrrd', 'lrrrrrrrdd', 'rrrrrrrrdd', '.rrrrrrdd.', '..rrdddd..', '...dddd...']
};
