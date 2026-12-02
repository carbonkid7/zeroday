// The loop: Creator writes bots, the Gym tests them, what went wrong goes back
// to the Creator, repeat. Runs in the page; bots run in workers.
let nextId = 1;

// One bot, one worker, one time limit. A hang counts as losing every fight.
export function test(code, profile, { fights = 100, seed = 1, limit = 8000 } = {}) {
  return new Promise((done) => {
    const w = new Worker('gym.worker.js', { type: 'module' });
    const end = (report) => { clearTimeout(timer); w.terminate(); done(report); };
    const fail = (error) => end({ fights, winRate: 0, margin: -100, error, text: `It failed. ${error}` });
    const timer = setTimeout(() => fail('Too slow: it was stopped.'), limit);
    w.onmessage = (e) => end(e.data.report);
    w.onerror = (e) => fail(e.message || 'Worker error');
    w.postMessage({ id: nextId++, type: 'trial', code, profile, fights, seed });
  });
}

const better = (a, b) => b.report.winRate - a.report.winRate || b.report.margin - a.report.margin;

export async function train(profile, { create, rounds = 3, budget = 90_000, fights = 100, onEvent = () => {}, now = () => performance.now() }) {
  const started = now(), pool = [], failures = [];
  const starter = { name: 'Starter bot', code: null, report: await test(null, profile, { fights, seed: 1 }) };
  onEvent({ type: 'starter', bot: starter });
  for (let round = 1; round <= rounds; round++) {
    const left = budget - (now() - started);
    if (left < 12_000) break;
    const best = [...pool].sort(better);
    onEvent({ type: 'round', round });
    await Promise.all([0, 1, 2, 3].map(async (i) => {
      const parent = round === 1 ? null : best[i % 2] ?? null; // repair the two best, two ways each
      try {
        const bot = await create({ profile, angle: i, previous: parent && { code: parent.code, report: parent.report }, timeout: Math.min(25_000, left) });
        bot.round = round; bot.parent = parent?.name ?? null;
        bot.report = await test(bot.code, profile, { fights, seed: 1 });
        pool.push(bot); onEvent({ type: 'bot', bot });
      } catch (e) { failures.push(e.message); onEvent({ type: 'failed', round, error: e.message }); }
    }));
    if (!pool.length) break;
    const top = [...pool].sort(better)[0];
    onEvent({ type: 'best', round, bot: top });
  }
  if (!pool.length) throw new Error(failures[0] ?? 'no bots');
  const best = [...pool].sort(better)[0];
  // Picking the best of many flatters it, so the reported numbers come from
  // fresh fights that were never used for picking.
  const [before, after] = await Promise.all([test(null, profile, { fights: 300, seed: 2 }), test(best.code, profile, { fights: 300, seed: 2 })]);
  return { best, before, after, pool, failures, seconds: (now() - started) / 1000 };
}
