// Gym: tests a bot against the Clone in many fast fights and explains how it
// lost health. Pure code, shared by the worker and the tests.
import { fight, makeClone, seeded } from './scout.js';

export function trial(adapter, decide, profile, { fights = 100, seed = 1, record = 0, swap = null } = {}) {
  const taken = {}, dealt = {};
  const replays = [];
  let wins = 0, draws = 0, margin = 0, error = null;
  for (let i = 0; i < fights && !error; i++) {
    const clone = makeClone(profile, adapter, seeded(seed * 7919 + i), swap);
    let me, foe; // the bot's and the clone's own view before this tick
    const bot = (view, memory) => {
      me = view;
      try {
        const move = decide(view, memory);
        if (!adapter.moves.includes(move)) throw new Error(`returned ${JSON.stringify(move)}, which is not a move`);
        return move;
      } catch (e) { error ??= String(e?.message ?? e).slice(0, 200); return adapter.rest; }
    };
    const frames = i < record ? [] : null;
    const r = fight(adapter, seed * 104729 + i, (v) => (foe = v, clone(v)), bot, null, (s) => {
      if (frames && s.tick % 2 === 0) frames.push({ tick: s.tick, f: s.f.map(({ x, y, dir, hp, act, t }) => ({ x, y, dir, hp, act, t })) });
      const now = adapter.observe(s, 1), then = adapter.observe(s, 0);
      const note = (table, loss, hitter, victim) => {
        if (loss <= 0) return;
        const k = `${hitter.me.action} vs ${victim.me.action}, ${adapter.situationKey(me).split('|')[0]} range`;
        const row = (table[k] ??= { times: 0, health: 0 }); row.times++; row.health += loss;
      };
      note(taken, me.me.health - now.me.health, foe, me);
      note(dealt, foe.me.health - then.me.health, me, foe);
    });
    if (frames) replays.push(frames);
    if (r.winner === 1) wins++; else if (r.winner === null) draws++;
    margin += r.health[1] - r.health[0];
  }
  if (error) return { fights, winRate: 0, margin: -100, error, text: `It failed, which counts as losing every fight. Error: ${error}` };
  const list = (t) => Object.entries(t).sort((a, b) => b[1].health - a[1].health).slice(0, 6)
    .map(([k, v]) => `- ${k}: ${v.times} times, ${v.health} health`).join('\n') || '- none';
  const winRate = (wins + draws / 2) / fights;
  margin /= fights;
  return { fights, winRate, margin, error: null, replays,
    text: `Win rate ${Math.round(winRate * 100)}%. Average health lead at the end: ${margin.toFixed(1)}.
Health you lost (their move vs what you were doing):\n${list(taken)}\nHealth you took (your move vs what they were doing):\n${list(dealt)}` };
}

// Coach: for each habit, tries every other move in its place and keeps the one
// that helps the player's copy most against this rival. The size of the gain is
// measured again on new fights, and swaps that don't hold up are dropped.
export function advise(adapter, decide, profile, found, { search = 60, confirm = 200 } = {}) {
  const lead = (swap, fights, seed) => -trial(adapter, decide, profile, { fights, seed, swap }).margin;
  const before = lead(null, confirm, 12), out = [];
  for (const h of found) {
    const options = adapter.moves.filter((m) => m !== adapter.rest && m !== h.move)
      .map((instead) => ({ instead, score: lead({ ...h, instead }, search, 11) })).sort((a, b) => b.score - a.score);
    const instead = options[0].instead, gain = lead({ ...h, instead }, confirm, 12) - before;
    if (gain >= 2) out.push({ ...h, instead, gain, fights: confirm });
  }
  out.sort((a, b) => b.gain - a.gain);
  return out.filter((a, i) => out.findIndex((b) => b.when === a.when) === i).slice(0, 3); // one per situation
}
