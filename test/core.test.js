import test from 'node:test';
import assert from 'node:assert/strict';
import * as game from '../public/adapters/fighter.js';
import * as sim from '../public/sim.js';
import { Watcher, emptyProfile, fight, makeClone, seeded, habits } from '../public/scout.js';

import { advise } from '../public/gym.js';

const random = (seed) => { const r = seeded(seed); let m = 'idle', n = 0; return () => { if (n-- <= 0) { m = game.moves[Math.floor(r() * 8)]; n = 8 + r() * 14; } return m; }; };
// A person with habits: kicks at mid range, throws up close, jumps when hurt.
const habitual = (seed, noise = 0.25) => {
  const r = seeded(seed); let m = 'idle', n = 0;
  return (v) => {
    if (n-- > 0 || !v.canAct) return v.canAct ? m : 'idle';
    n = 8 + r() * 14;
    if (r() < noise) return (m = game.moves[1 + Math.floor(r() * 7)]);
    if (v.me.health <= 35) return (m = v.distance < 190 ? 'jump' : 'back');
    return (m = v.distance > 190 ? 'forward' : v.distance > 105 ? 'kick' : v.opponent.action === 'block' ? 'throw' : 'punch');
  };
};
const run = (seed, a, b) => { const trace = []; const r = fight(game, seed, a, b, null, (s) => trace.push(JSON.stringify(s.f))); return { r, trace: trace.join() }; };

test('same seed and inputs give the same fight', () => {
  const one = run(7, random(1), game.starterBot), two = run(7, random(1), game.starterBot);
  assert.equal(one.trace, two.trace);
  assert.notEqual(one.trace, run(8, random(1), game.starterBot).trace);
});

test('the opponent is always seen exactly 12 ticks late', () => {
  const xs = [], bot = random(3);
  fight(game, 1, random(4), bot, null, (s) => {
    xs.push(s.f[1].x);
    if (xs.length > 12) assert.equal(game.observe(s, 0).opponent.x, xs.at(-13));
  });
});

test('neither side of the arena has an advantage', () => {
  let a = 0, b = 0;
  for (let i = 0; i < 300; i++) { const w = fight(game, i, random(i), random(i + 9999)).winner; if (w === 0) a++; if (w === 1) b++; }
  assert.ok(Math.abs(a - b) < 60, `${a} vs ${b}`);
});

test('block stops a punch, throw beats block, fighters stay in bounds', () => {
  const close = () => { const s = sim.init(1); s.f[0].x = 460; s.f[1].x = 530; return s; };
  let s = close(); for (let i = 0; i < 12; i++) sim.step(s, 'punch', 'block'); assert.equal(s.f[1].hp, 99);
  s = close(); for (let i = 0; i < 12; i++) sim.step(s, 'throw', 'block'); assert.equal(s.f[1].hp, 88);
  fight(game, 5, random(8), random(9), null, (st) => {
    for (const f of st.f) assert.ok(f.x >= sim.HALF && f.x <= sim.ARENA - sim.HALF && f.y >= 0);
  });
});

function evaluate(player, n = 30) {
  const sum = { total: 0, hits: 0, baselineHits: 0 };
  for (let i = 0; i < n; i++) {
    const profile = emptyProfile(game.id), p = player(i);
    fight(game, i, p, game.starterBot, new Watcher(game, profile));
    const w = new Watcher(game, profile, { scoring: true });
    fight(game, 500 + i, p, game.starterBot, w);
    for (const k in sum) sum[k] += w.score[k];
  }
  return { perRound: sum.total / n, hit: sum.hits / sum.total, base: sum.baselineHits / sum.total };
}

test('the predictor beats the baseline on a player with habits', (t) => {
  const e = evaluate((i) => habitual(i)); t.diagnostic(JSON.stringify(e));
  assert.ok(e.hit > e.base + 0.1);
});

test('the predictor finds nothing in a random player', (t) => {
  const e = evaluate((i) => random(i)); t.diagnostic(JSON.stringify(e));
  assert.ok(e.hit < 0.25);
});

test('the clone moves like the player it copies', (t) => {
  const mix = (p) => { const n = p.decisions; return Object.fromEntries(Object.entries(p.groups['']).map(([k, v]) => [k, +(v / n).toFixed(2)])); };
  const src = emptyProfile(game.id), copy = emptyProfile(game.id);
  for (let i = 0; i < 10; i++) fight(game, i, habitual(i), game.starterBot, new Watcher(game, src));
  for (let i = 0; i < 10; i++) fight(game, 99 + i, makeClone(src, game, seeded(i)), game.starterBot, new Watcher(game, copy));
  t.diagnostic(`source ${src.decisions} ${JSON.stringify(mix(src))}`); t.diagnostic(`clone ${copy.decisions} ${JSON.stringify(mix(copy))}`);
  const a = mix(src), b = mix(copy);
  for (const m of game.moves.slice(1)) assert.ok(Math.abs((a[m] ?? 0) - (b[m] ?? 0)) < 0.15, m);
  assert.ok(Math.abs(copy.decisions / src.decisions - 1) < 0.35);
});

test('tested advice swaps a habit for another legal move and gains health', (t) => {
  const p = emptyProfile(game.id);
  for (let i = 0; i < 3; i++) fight(game, i, habitual(i), game.starterBot, new Watcher(game, p));
  const list = advise(game, game.starterBot, p, habits(p, game, 6));
  t.diagnostic(list.map((a) => `${a.when}: ${a.move} -> ${a.instead} +${a.gain.toFixed(1)}`).join(' | ') || 'none');
  for (const a of list) assert.ok(a.gain >= 2 && a.instead !== a.move && game.moves.includes(a.instead));
});
