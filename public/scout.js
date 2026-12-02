// Scout (habit counts), Predictor (next move) and Clone (a simulated copy of
// the person). Plain code, no AI model. Knows nothing about fighting: every
// game-specific word comes from the adapter.

const BUCKETS = [0, 2, 4, 7, 11, 16, 22, 30, 45, 60, 90]; // ticks
const bucket = (n) => { let i = 0; while (i + 1 < BUCKETS.length && n >= BUCKETS[i + 1]) i++; return i; };
const PRIOR = 3; // how many examples a group needs before it outweighs the broader one
const RETAP = 10; // letting go and re-pressing a held move this fast is one decision

const bump = (table, key, item) => { const row = (table[key] ??= {}); row[item] = (row[item] ?? 0) + 1; };
const total = (row) => Object.values(row ?? {}).reduce((a, b) => a + b, 0);
const top = (row) => Object.entries(row ?? {}).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0]?.[0] ?? null;

// Broadest group first. The previous move ranks second because people repeat sequences.
function groups(key, previous) {
  const [first, ...others] = key.split('|');
  const out = ['', first, `${first}>${previous}`];
  let k = out[2];
  for (const part of others) out.push(k += `|${part}`);
  return out;
}

export const emptyProfile = (game) => ({ version: 1, game, decisions: 0, groups: {}, situations: {}, holds: {}, gaps: {} });

// Rebuilds a profile from known keys and whole numbers only. Used for loaded
// files and for everything the server receives: names, notes or instructions
// hidden in a profile are dropped here.
const PART = /^[a-z]{0,12}(?:>[a-z]{1,12})?(?:\|[a-z]{1,12}){0,3}$/;
export function cleanProfile(raw, adapter) {
  const table = (t, allowed) => {
    const out = {};
    for (const [k, row] of Object.entries(t ?? {}).slice(0, 3000)) {
      if (!PART.test(k) || !row || typeof row !== 'object') continue;
      for (const [m, n] of Object.entries(row)) if (allowed(m) && Number.isInteger(n) && n > 0 && n < 1e6) (out[k] ??= {})[m] = n;
    }
    return out;
  };
  const isMove = (m) => adapter.moves.includes(m), isBucket = (b) => /^\d{1,2}$/.test(b) && b < BUCKETS.length;
  const out = { ...emptyProfile(adapter.id), groups: table(raw?.groups, isMove), situations: table(raw?.situations, isMove),
    holds: table(raw?.holds, isBucket), gaps: table(raw?.gaps, isBucket) };
  out.decisions = total(out.groups['']);
  if (!out.decisions || raw.game !== adapter.id) throw new Error('This is not a saved DayZero profile.');
  return out;
}

export function record(profile, d) {
  profile.decisions++;
  for (const g of groups(d.key, d.previous)) bump(profile.groups, g, d.move);
  bump(profile.situations, d.key, d.move);
  bump(profile.gaps, 'all', bucket(d.gap));
  if (d.hold != null) bump(profile.holds, d.previous, bucket(d.hold));
}

// Each narrower group refines the broader one in proportion to its evidence.
export function distribution(profile, adapter, key, previous) {
  const options = adapter.moves.filter((m) => m !== adapter.rest);
  let p = Object.fromEntries(options.map((m) => [m, 1 / options.length]));
  for (const g of groups(key, previous)) {
    const row = profile.groups[g];
    if (!row) continue;
    const n = total(row);
    for (const m of options) p[m] = ((row[m] ?? 0) + PRIOR * p[m]) / (n + PRIOR);
  }
  return p;
}

export function predict(profile, adapter, key, previous) {
  if (!profile.decisions) return null;
  const p = distribution(profile, adapter, key, previous);
  const move = top(p);
  return { move, chance: p[move] };
}
export const baseline = (profile) => top(profile.groups['']);

// Watches one player. Call before(view) ahead of reading their input, and
// after(view) once the tick has run.
export class Watcher {
  constructor(adapter, profile, { scoring = false, learn = true } = {}) {
    Object.assign(this, { adapter, profile, scoring, learn });
    this.previous = 'start'; this.hold = 0; this.gap = 0;
    this.locked = null; this.tick = 0; this.log = [];
    this.score = { total: 0, hits: 0, baselineHits: 0 };
  }

  // A prediction stands until the situation changes or the person moves. It is
  // frozen and replaced whole, never edited.
  before(view) {
    this.tick++;
    this.key = this.adapter.situationKey(view);
    if (this.scoring && (!this.locked || this.locked.key !== this.key)) {
      const p = predict(this.profile, this.adapter, this.key, this.previous);
      this.locked = p && Object.freeze({ ...p, key: this.key, at: this.tick, baseline: baseline(this.profile) });
    }
    return this.locked;
  }

  after(view) {
    const move = view.started, isHeld = this.adapter.held.includes(this.previous);
    if (!move) {
      if (isHeld && view.me.action === this.previous) { this.hold += 1 + this.gap; this.gap = 0; }
      else if (view.canAct) this.gap++;
      return null;
    }
    if (isHeld && move === this.previous && this.gap <= RETAP) { this.hold++; return null; }
    const d = { tick: this.tick, key: this.key, previous: this.previous, move, gap: this.gap, hold: isHeld ? this.hold : null };
    if (this.scoring && this.locked) {
      const { move: predicted, baseline: base, at, chance } = this.locked;
      Object.assign(d, { predicted, chance, baseline: base, lead: this.tick - at, hit: predicted === move });
      this.score.total++;
      if (d.hit) this.score.hits++;
      if (base === move) this.score.baselineHits++;
    }
    this.log.push(d);
    if (this.learn) record(this.profile, d);
    this.previous = move; this.hold = 1; this.gap = 0; this.locked = null;
    return d;
  }
}

// A bot that plays like the profile. rng must be seeded by the caller. `swap`
// breaks one habit: in that situation it plays `instead` where it would have
// played `move`. The Gym uses this to test advice.
export function makeClone(profile, adapter, rng, swap = null) {
  const pick = (row, fallback) => {
    const n = total(row);
    if (!n) return fallback;
    let r = rng() * n;
    for (const [k, v] of Object.entries(row)) if ((r -= v) < 0) return k;
    return fallback;
  };
  const ticks = (row, fallback) => {
    const i = Number(pick(row, -1));
    if (i < 0) return fallback;
    const lo = BUCKETS[i], hi = BUCKETS[i + 1] ?? lo + 30;
    return lo + Math.floor(rng() * (hi - lo));
  };
  let previous = 'start', wait = ticks(profile.gaps.all, 10), hold = 0, pending = null;
  return (view) => {
    if (pending && view.started === pending) {
      previous = pending; pending = null;
      hold = adapter.held.includes(previous) ? ticks(profile.holds[previous], 12) : 0;
      wait = ticks(profile.gaps.all, 10);
    }
    if (!view.canAct) { hold = 0; return adapter.rest; }
    if (pending) return pending;
    if (hold-- > 0) return previous;
    if (wait-- > 0) return adapter.rest;
    const key = adapter.situationKey(view);
    pending = pick(distribution(profile, adapter, key, previous), adapter.rest);
    if (swap && pending === swap.move && swap.parts.every((x) => key.split('|').includes(x))) pending = swap.instead;
    if (pending === view.me.action) { // already doing it: keep holding
      pending = null; hold = ticks(profile.holds[previous], 12); wait = ticks(profile.gaps.all, 10);
      return previous;
    }
    return pending;
  };
}

// Where this person is most predictable: how often they pick one move in a
// situation, compared with how often they pick it overall.
export function habits(profile, adapter, limit = 5, minimum = 5) {
  const pooled = {};
  for (const [key, row] of Object.entries(profile.situations)) {
    const parts = key.split('|');
    for (let i = 0; i < parts.length; i++) {
      for (let j = i; j < parts.length; j++) {
        const label = i === j ? parts[i] : `${parts[i]}|${parts[j]}`;
        for (const [m, n] of Object.entries(row)) { pooled[label] ??= {}; pooled[label][m] = (pooled[label][m] ?? 0) + n; }
      }
    }
  }
  const found = [], overall = profile.groups[''] ?? {};
  for (const [label, row] of Object.entries(pooled)) {
    const when = adapter.phrase(label.split('|'));
    const n = total(row);
    if (!when || n < minimum) continue;
    for (const [move, count] of Object.entries(row)) {
      const share = count / n, usual = overall[move] / profile.decisions;
      if (count < 3 || share < 0.3 || share <= usual) continue;
      found.push({ parts: label.split('|'), when, move, share, usual, count, total: n, weight: (share - usual) * Math.sqrt(n),
        text: `${when}, you ${adapter.say(move)} ${Math.round(share * 100)}% of the time` });
    }
  }
  found.sort((a, b) => b.weight - a.weight);
  const seen = {}; // at most two habits about the same move, so the list stays varied
  return found.filter((h) => (seen[h.move] = (seen[h.move] ?? 0) + 1) <= Math.max(2, limit / 4)).slice(0, limit);
}

// Headless fight used by the tests and the Gym. Bots are (view, memory) => move.
export function fight(adapter, seed, botA, botB, watcher = null, onTick = null) {
  const s = adapter.init(seed), memory = [{}, {}];
  while (!adapter.isOver(s)) {
    const a = adapter.observe(s, 0), b = adapter.observe(s, 1);
    watcher?.before(a);
    adapter.step(s, botA(a, memory[0]), botB(b, memory[1]));
    watcher?.after(adapter.observe(s, 0));
    onTick?.(s);
  }
  return { ...adapter.result(s), state: s };
}

export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
