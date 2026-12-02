// Screen flow. Right now this runs the step 2 go/no-go test: learn from round
// one, predict round two, and compare with always guessing the commonest move.
import * as adapter from './adapters/fighter.js';
import { Keyboard, playRound } from './game.js';
import { Watcher, emptyProfile, baseline } from './scout.js';

const $ = (id) => document.getElementById(id);
const keys = new Keyboard();
const show = (id) => { for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== id; document.activeElement?.blur(); };
const pct = (n, d) => (d ? `${Math.round((100 * n) / d)}%` : 'n/a');
const el = (tag, text, cls) => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; return e; };

let waiting = null;
const press = (button) => new Promise((ok) => { waiting = button; button.onclick = () => { waiting = null; ok(); }; });
addEventListener('keydown', (e) => { if (e.code === 'Enter' && !e.repeat && waiting) { e.preventDefault(); waiting.click(); } });

async function round(profile, scoring) {
  show('fight');
  const watcher = new Watcher(adapter, profile, { scoring });
  $('status').textContent = scoring ? 'Predicting your next move' : 'Learning how you play';
  $('guess').textContent = ''; $('score').textContent = '';
  const result = await playRound({
    adapter, canvas: $('arena'), keys, seed: crypto.getRandomValues(new Uint32Array(1))[0], bot: adapter.starterBot, watcher,
    onTick({ state, locked, decision }) {
      $('hp0').style.width = `${state.f[0].hp}%`; $('hp1').style.width = `${state.f[1].hp}%`;
      $('clock').textContent = Math.max(0, Math.ceil(30 - state.tick / 60));
      if (!scoring) { $('score').textContent = `${profile.decisions} moves seen`; return; }
      if (locked) $('guess').textContent = `I think you'll ${locked.move}`;
      if (decision) $('score').textContent = `Right ${watcher.score.hits} of ${watcher.score.total}`;
    },
  });
  return { ...result, score: watcher.score };
}

const outcome = (r) => (r.winner === 0 ? 'You won' : r.winner === 1 ? 'You lost' : 'Draw');

async function main() {
  await press($('start'));
  for (;;) {
    const profile = emptyProfile(adapter.id);
    $('hp0').style.width = $('hp1').style.width = '100%';
    const one = await round(profile, false);
    show('after');
    $('afterTitle').textContent = outcome(one);
    $('afterBody').replaceChildren(
      el('p', `I saw ${profile.decisions} of your moves. Your most common was ${baseline(profile) ?? 'nothing'}.`),
      el('p', 'Play the next round normally. I will guess each move before you make it.', 'dim'));
    $('next').textContent = 'Fight again';
    await press($('next'));

    $('hp0').style.width = $('hp1').style.width = '100%';
    const two = await round(profile, true);
    const { hits, baselineHits, total } = two.score;
    show('after');
    $('afterTitle').textContent = outcome(two);
    const pair = el('div', '', 'pair');
    for (const [n, label] of [[hits, 'my predictions'], [baselineHits, 'always guessing your most common move']]) {
      const d = el('div', ''); d.append(el('span', pct(n, total), 'big'), el('span', label)); pair.append(d);
    }
    $('afterBody').replaceChildren(pair, el('p', `Scored on ${total} moves from this round only.`, 'dim'));
    $('next').textContent = 'Run the test again';
    if (location.hostname === '127.0.0.1') {
      fetch('/api/test-log', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rounds: [one, two] }) }).catch(() => {});
    }
    await press($('next'));
  }
}
main();
