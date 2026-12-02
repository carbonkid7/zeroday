// The fighting game rules. Deterministic: 50 ticks a second, seeded random
// numbers, no DOM, no clock, no Math.random. The live game and the Gym both
// import this file. step() updates the state it is given and returns it.

export const TPS = 50;
export const ROUND_TICKS = 30 * TPS;
export const DELAY = 12; // every fighter sees the opponent 12 ticks (240 ms) ago
export const ARENA = 1000;
export const HALF = 30; // half a body width
export const MAX_HP = 100;
export const COOLDOWN = 18; // ticks after a ground attack before either side may attack again

export const MOVES = ['idle', 'forward', 'back', 'jump', 'punch', 'kick', 'block', 'throw'];

// startup / active / recovery are ticks. reach is centre to centre.
export const ATTACKS = {
  punch:   { startup: 5,  active: 3, recovery: 9,  reach: 100, damage: 6,  stun: 14, push: 34 },
  kick:    { startup: 12, active: 4, recovery: 17, reach: 155, damage: 10, stun: 18, push: 46 },
  throw:   { startup: 7,  active: 2, recovery: 24, reach: 80,  damage: 12, stun: 40, push: 90 },
  airkick: { startup: 4,  active: 40, recovery: 0, reach: 95,  damage: 9,  stun: 18, push: 40 },
};
export const WALK = { forward: 4, back: 3 };
const JUMP_V = 13, GRAVITY = 0.72, JUMP_VX = 5.2;
const BLOCK_STUN = 10, CHIP = 1;
const FREE = new Set(['idle', 'forward', 'back', 'block']);

const fighter = (x, dir) => ({
  x, y: 0, vx: 0, vy: 0, dir, hp: MAX_HP, act: 'idle', t: 0, landed: false, started: null, cool: 0,
});
const snap = (f) => ({ x: f.x, y: f.y, hp: f.hp, act: f.act });

export function init(seed = 1) {
  const f = [fighter(340, 1), fighter(660, -1)];
  return {
    tick: 0, rng: seed >>> 0, random: [0, 0], f,
    past: f.map((p) => Array.from({ length: DELAY + 1 }, () => snap(p))),
    events: [],
  };
}

function rand(s) { // mulberry32
  s.rng = (s.rng + 0x6d2b79f5) >>> 0;
  let t = s.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const canAct = (f) => FREE.has(f.act);
export const seenOpponent = (s, player) => s.past[1 - player][s.tick % (DELAY + 1)];
export const isOver = (s) => s.tick >= ROUND_TICKS || s.f[0].hp <= 0 || s.f[1].hp <= 0;
export function result(s) {
  const [a, b] = s.f;
  return { winner: a.hp === b.hp ? null : a.hp > b.hp ? 0 : 1, health: [a.hp, b.hp], ticks: s.tick };
}

function set(f, act) { f.act = act; f.t = 0; f.landed = false; }

function control(f, move) {
  f.started = null;
  if (f.act === 'jump' && (move === 'kick' || move === 'punch')) { set(f, 'airkick'); return; }
  if (ATTACKS[move] && f.cool > 0) move = 'idle';
  if (!canAct(f) || move === f.act) return;
  if (move === 'jump') {
    f.vx = f.act === 'forward' ? JUMP_VX * f.dir : f.act === 'back' ? -JUMP_VX * f.dir : 0;
    f.vy = JUMP_V;
  }
  if (ATTACKS[move]) f.cool = ATTACKS[move].startup + ATTACKS[move].active + ATTACKS[move].recovery + COOLDOWN;
  set(f, move);
  if (move !== 'idle') f.started = move;
}

function advance(f) {
  f.t++;
  if (f.cool > 0) f.cool--;
  if (f.act === 'forward') f.x += WALK.forward * f.dir;
  else if (f.act === 'back') f.x -= WALK.back * f.dir;
  if (f.y > 0 || f.vy > 0) {
    f.x += f.vx; f.y += f.vy; f.vy -= GRAVITY;
    if (f.y <= 0) {
      f.y = 0; f.vy = 0; f.vx = 0;
      if (f.act === 'jump' || f.act === 'airkick') set(f, 'idle');
    }
    return;
  }
  const a = ATTACKS[f.act];
  if (a && f.t >= a.startup + a.active + a.recovery) set(f, 'idle');
  else if ((f.act === 'hit' || f.act === 'down' || f.act === 'guard') && f.t >= f.stun) set(f, 'idle');
}

// Which attack, if any, connects this tick. Both sides are checked before
// either is applied, so player order never decides a trade.
function connects(me, foe) {
  const a = ATTACKS[me.act];
  if (!a || me.landed || me.t < a.startup || me.t >= a.startup + a.active) return null;
  const gap = (foe.x - me.x) * me.dir;
  if (gap < -HALF || gap > a.reach || foe.act === 'down') return null;
  if (me.act === 'throw') return foe.y > 0 || foe.act === 'hit' || foe.act === 'guard' ? null : a;
  if (me.act !== 'airkick' && foe.y > 55) return null;
  if (me.act === 'airkick' && me.y > 115 + foe.y) return null;
  return a;
}

function applyHit(s, i, a) {
  const me = s.f[i], foe = s.f[1 - i], kind = s.hitKinds[i];
  me.landed = true;
  const blocked = s.blocking[1 - i] && kind !== 'throw';
  foe.hp = Math.max(0, foe.hp - (blocked ? CHIP : a.damage));
  set(foe, blocked ? 'guard' : kind === 'throw' ? 'down' : 'hit');
  foe.stun = blocked ? BLOCK_STUN : a.stun;
  foe.x += me.dir * a.push * (blocked ? 0.8 : 1);
  s.events.push({ type: blocked ? 'block' : kind, by: i, damage: blocked ? CHIP : a.damage, x: (me.x + foe.x) / 2, y: 95 + foe.y });
}

export function step(s, moveA, moveB) {
  s.events = [];
  const [a, b] = s.f;
  for (const [f, foe] of [[a, b], [b, a]]) {
    if (canAct(f) && f.x !== foe.x) f.dir = foe.x > f.x ? 1 : -1;
  }
  control(a, MOVES.includes(moveA) ? moveA : 'idle');
  control(b, MOVES.includes(moveB) ? moveB : 'idle');
  advance(a); advance(b);

  const hits = [connects(a, b), connects(b, a)];
  s.hitKinds = [a.act, b.act];
  s.blocking = [a.act === 'block' || a.act === 'guard', b.act === 'block' || b.act === 'guard'];
  if (hits[0]) applyHit(s, 0, hits[0]);
  if (hits[1]) applyHit(s, 1, hits[1]);

  // Walls, then bodies: fighters cannot stand inside each other.
  const wall = (f) => { f.x = Math.min(ARENA - HALF, Math.max(HALF, f.x)); };
  wall(a); wall(b);
  const overlap = HALF * 2 - Math.abs(a.x - b.x);
  if (overlap > 0 && Math.abs(a.y - b.y) < 90) {
    const side = a.x === b.x ? -a.dir : a.x < b.x ? -1 : 1;
    a.x += (side * overlap) / 2; b.x -= (side * overlap) / 2;
    wall(a); wall(b);
    const left = HALF * 2 - Math.abs(a.x - b.x);
    if (left > 0) { // one is against the wall, so the other gives way
      if (a.x <= HALF || a.x >= ARENA - HALF) b.x -= side * left; else a.x += side * left;
    }
  }

  // This slot held the oldest snapshot. After tick++ the next slot is the one
  // written DELAY ticks ago, which is what seenOpponent reads.
  const slot = s.tick % (DELAY + 1);
  s.past[0][slot] = snap(a); s.past[1][slot] = snap(b);
  s.tick++;
  s.random = [rand(s), rand(s)];
  return s;
}
