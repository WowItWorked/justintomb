// The two action rooms. update() returns 'run', 'hit' or 'done'.
// shield(seconds) is the free pass: the hero cannot be hurt until it runs out.
import { CONFIG } from '../data/config.js';
import { drawWall, drawFloor, drawDoor, W, H, FLOOR_Y } from './scene.js';
import { drawHero, drawSprite, ROCK, HERO } from './sprites.js';

const HERO_SX = 32;   // where the runner stands on screen

function drawShielded(ctx, x, y, facing, walkT, safe, t) {
  drawHero(ctx, x, y, facing, walkT);
  if (safe > 0) {     // a little star over the hero's head while the free pass lasts
    ctx.fillStyle = '#fff';
    const b = Math.floor(t * 8) % 2;
    ctx.fillRect(Math.round(x) + 4, Math.round(y) - 6 - b, 2, 4); ctx.fillRect(Math.round(x) + 3, Math.round(y) - 5 - b, 4, 2);
  }
}

// ---- Sprint across the crumbling floor: one move, jump.
export class Runner {
  constructor(course) { this.c = course; this.reset(); }
  reset() { this.dist = 0; this.y = 0; this.vy = 0; this.air = false; this.falling = false; this.t = 0; this.safe = 0; }
  progress() { return Math.min(1, this.dist / this.c.length); }
  overGap() {
    const cx = this.dist + HERO.w / 2;
    return this.c.gaps.some(g => cx >= g.x && cx <= g.x + g.w);
  }
  shield(seconds) { this.safe = seconds; this.y = 0; this.vy = 0; this.air = false; this.falling = false; }
  update(dt, inp) {
    const k = CONFIG.action.runner;
    this.t += dt;
    this.dist += this.c.speed * dt;
    if (this.safe > 0) {
      // carried across on the free pass; it never ends in the middle of a gap
      this.safe -= dt;
      if (this.safe <= 0 && this.overGap()) this.safe = 0.05;
      return this.dist >= this.c.length ? 'done' : 'run';
    }
    if (inp.jump && !this.air) { this.air = true; this.vy = k.jumpV; this.jumped = true; }
    if (this.air) {
      this.vy -= k.gravity * dt;
      this.y += this.vy * dt;
      if (this.y <= 0 && !this.falling) {
        if (this.overGap()) this.falling = true;
        else { this.y = 0; this.vy = 0; this.air = false; }
      }
    } else if (this.overGap()) { this.air = true; this.falling = true; this.vy = 0; }
    if (this.y < -26) return 'hit';
    if (this.dist >= this.c.length) return 'done';
    return 'run';
  }
  draw(ctx, t, p) {
    drawWall(ctx, p, this.dist * 0.5, t);
    drawFloor(ctx, p, this.dist);
    const sx = wx => Math.round(wx - this.dist + HERO_SX);
    ctx.fillStyle = p.pit;
    for (const g of this.c.gaps) { const x = sx(g.x); if (x < W && x + g.w > 0) ctx.fillRect(x, FLOOR_Y, g.w, H - FLOOR_Y); }
    // the floor behind the hero has already crumbled away
    const edge = 10 + Math.floor(this.t * 6) % 2;
    ctx.fillRect(0, FLOOR_Y, edge, H - FLOOR_Y);
    ctx.fillStyle = p.floor;
    for (let i = 0; i < 3; i++) { const fy = FLOOR_Y + ((this.t * 40 + i * 9) % 14); ctx.fillRect(1 + i * 3, fy, 3, 3); }
    const dx = sx(this.c.length + 26);
    if (dx < W) drawDoor(ctx, p, dx, 1);
    drawShielded(ctx, HERO_SX, FLOOR_Y - HERO.h - this.y, 1, this.air ? null : this.t, this.safe, t);
  }
}

// ---- Dodge the falling rocks: one move, run left or right.
// slip (ice temple) gives the hero momentum; push (sunken temple) is a steady current in pixels per second.
export class Dodge {
  constructor(course) { this.c = course; this.slip = false; this.push = 0; this.reset(); }
  reset() { this.t = 0; this.x = 75; this.v = 0; this.target = null; this.targetDir = 0; this.facing = 1; this.moving = false; this.rx = {}; this.safe = 0; }
  progress() { return Math.min(1, this.t / CONFIG.action.seconds); }
  shield(seconds) { this.safe = seconds; }
  setTarget(x) { this.target = x; this.targetDir = Math.sign(x - this.x); }
  update(dt, inp) {
    const k = CONFIG.action.dodge;
    this.t += dt;
    if (this.safe > 0) this.safe -= dt;
    let dir = inp.dir;
    if (dir) this.target = null;
    else if (this.target != null) {
      const d = this.target - this.x;
      if (Math.abs(d) < 1.5 || (this.slip && Math.sign(d) !== this.targetDir)) this.target = null; else dir = Math.sign(d);
    }
    this.moving = !!dir;
    if (dir) this.facing = dir;
    if (this.slip) {
      const I = CONFIG.twists.ice;
      if (dir) this.v = Math.max(-k.heroSpeed, Math.min(k.heroSpeed, this.v + dir * I.dodgeAccel * dt));
      else { const f = I.dodgeFriction * dt; this.v = Math.abs(this.v) <= f ? 0 : this.v - Math.sign(this.v) * f; }
    } else this.v = dir * k.heroSpeed;
    const nx = this.x + (this.v + this.push) * dt;
    this.x = Math.max(2, Math.min(W - 12, nx));
    if (this.x !== nx) this.v = 0;
    for (let i = 0; i < this.c.rocks.length; i++) {
      const r = this.c.rocks[i];
      if (r.t > this.t) break;
      if (this.rx[i] == null) this.rx[i] = r.aim ? Math.round(this.x) : r.x;
      const pr = (this.t - r.t) / this.c.fall;
      if (this.safe <= 0 && pr >= 0.82 && pr < 1 && this.rx[i] < this.x + 8 && this.rx[i] + 10 > this.x + 2) return 'hit';
    }
    if (this.t >= CONFIG.action.seconds) return 'done';
    return 'run';
  }
  draw(ctx, t, p) {
    drawWall(ctx, p, 0, t);
    drawFloor(ctx, p);
    for (let i = 0; i < this.c.rocks.length; i++) {
      const r = this.c.rocks[i];
      if (r.t > this.t || this.rx[i] == null) continue;
      const pr = (this.t - r.t) / this.c.fall, x = this.rx[i];
      if (pr < 1) {
        // a growing shadow warns where the rock will land
        const w = Math.round(4 + 8 * pr);
        ctx.fillStyle = p.pit; ctx.fillRect(Math.round(x + 5 - w / 2), FLOOR_Y + 1, w, 3);
        drawSprite(ctx, ROCK.rows, ROCK.pal, x, -10 + pr * (FLOOR_Y - 9 + 10), false);
      } else if (pr < 1.35) {
        ctx.fillStyle = p.dust;
        const s = (pr - 1) * 30;
        ctx.fillRect(x - s, FLOOR_Y - 3, 3, 2); ctx.fillRect(x + 8 + s, FLOOR_Y - 3, 3, 2); ctx.fillRect(x + 3, FLOOR_Y - 5 - s / 2, 3, 2);
      }
    }
    drawShielded(ctx, this.x, FLOOR_Y - HERO.h, this.facing, this.moving ? this.t : null, this.safe, t);
  }
}
