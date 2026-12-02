// Screen flow: fight, scouting, training, rematch, report.
import * as adapter from './adapters/fighter.js';
import { Keyboard, playRound } from './game.js';
import { draw, portrait, MOVE_COLOR } from './art.js';
import { Watcher, emptyProfile, cleanProfile, habits } from './scout.js';
import { train, liveBot, coach } from './trainer.js';

const $ = (id) => document.getElementById(id);
const keys = new Keyboard();
const pct = (n, d = 1) => (d ? `${Math.round((100 * n) / d)}%` : 'n/a');
const el = (tag, text = '', cls = '') => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; return e; };
const show = (id) => { for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== id; document.activeElement?.blur(); scrollTo(0, 0); };

// Resolves with the name of whichever button is pressed. Enter presses the first.
let first = null;
const choose = (buttons) => new Promise((ok) => {
  first = Object.values(buttons)[0];
  for (const [name, b] of Object.entries(buttons)) b.onclick = () => { first = null; ok(name); };
});
addEventListener('keydown', (e) => {
  if (e.code === 'Enter' && !e.repeat && first && !first.hidden && !document.activeElement?.matches('button, summary, input')) { e.preventDefault(); first.click(); }
});

async function post(path, data) {
  const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data), signal: AbortSignal.timeout(30_000) });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error);
  return j;
}

// Written before the rematch, spoken by the browser.
function speak(text) {
  if (!text) return;
  try { const u = new SpeechSynthesisUtterance(text); u.rate = 1.1; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch { /* the line is still on screen */ }
}

async function round({ profile, scoring, rival, decide, voice = {} }) {
  show('fight');
  const watcher = new Watcher(adapter, profile, { scoring });
  $('rivalName').textContent = rival;
  $('status').textContent = scoring ? '' : 'Learning how you play';
  $('guess').textContent = ''; $('score').textContent = '';
  $('called').hidden = true;
  let calledAt = -1e9;
  const guide = [...document.querySelectorAll('#guide span')];
  $('hp0').style.width = $('hp1').style.width = '100%'; $('clock').textContent = 30;
  const result = await playRound({
    adapter, canvas: $('arena'), keys, seed: crypto.getRandomValues(new Uint32Array(1))[0], bot: decide, watcher, ready: scoring ? 110 : 170,
    onKeys: (down) => { for (const g of guide) g.classList.toggle('on', g.dataset.k.split(' ').some((k) => down.has(k))); },
    onTick({ state, locked, decision }) {
      $('hp0').style.width = `${state.f[0].hp}%`; $('hp1').style.width = `${state.f[1].hp}%`;
      $('clock').textContent = Math.max(0, Math.ceil(30 - state.tick / adapter.ticksPerSecond));
      if (!scoring) { $('score').textContent = `${profile.decisions} moves seen`; return; }
      if (locked) { $('guess').textContent = 'Your next move: '; $('guess').append(el('b', adapter.say(locked.move))); }
      const now = performance.now();
      if (now - calledAt > 1500) $('called').hidden = true;
      if (decision) {
        $('score').textContent = `Right ${watcher.score.hits} of ${watcher.score.total} (${pct(watcher.score.hits, watcher.score.total)})`;
        // Every so often, slow down on a correct call so people can see it happen.
        if (decision.hit && decision.lead >= 10 && now - calledAt > 5000) {
          calledAt = now;
          $('called').textContent = `Called it: ${adapter.say(decision.move)}`; $('called').hidden = false;
          const line = voice[decision.move];
          if (line) { $('status').textContent = `"${line}"`; speak(line); }
          return true;
        }
      }
    },
  });
  return { ...result, score: watcher.score };
}

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Redraws `paint(tick)` at game speed for as long as its screen stays open.
let showing = 0;
function animate(screen, paint) {
  const mine = ++showing, start = performance.now();
  const frame = (now) => {
    if (mine !== showing || $(screen).hidden) return;
    paint(Math.floor(Math.max(0, now - start) * adapter.ticksPerSecond / 1000));
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

// One habit, acted out by the player's own fighter.
function habitCard(h, ...more) {
  const c = el('div', '', 'card'), top = el('div', '', 'top'), canvas = el('canvas');
  c.style.setProperty('--c', MOVE_COLOR[h.move]); canvas.dataset.move = h.move;
  top.append(el('span', pct(h.share), 'big'), el('b', adapter.say(h.move)));
  c.append(canvas, top, el('div', h.when, 'when'), ...more);
  return c;
}
const actOut = (box, tick) => { for (const c of box.querySelectorAll('canvas')) portrait(c, c.dataset.move, tick, calm || !!c.dataset.color, c.dataset.color); };

function scouting(profile, title) {
  show('scouting');
  $('scoutTitle').textContent = title;
  const found = habits(profile, adapter, 4);
  $('habits').replaceChildren(...found.map((h) => habitCard(h, el('div', `${h.count} of ${h.total} times. Usually ${pct(h.usual)}.`, 'dim'))));
  $('scoutNote').textContent = found.length ? `From ${profile.decisions} of your moves.` : `No clear habits in ${profile.decisions} moves yet. Your rival has less to work with.`;
  animate('scouting', (tick) => actOut($('habits'), tick));
}

// Twelve real recorded Gym fights at a time, newest bots replacing the oldest.
function wall() {
  const cells = Array.from({ length: 12 }, () => ({ canvas: el('canvas'), frames: null, at: 0 }));
  $('wall').replaceChildren(...cells.map((c) => c.canvas));
  let next = 0, on = true;
  const paint = () => {
    if (!on) return;
    if (!$('training').hidden) for (const c of cells) if (c.frames?.length) { draw(c.canvas, c.frames[c.at % c.frames.length], { mini: true }); c.at++; }
    requestAnimationFrame(paint);
  };
  paint();
  return { add: (replays = []) => { for (const frames of replays) Object.assign(cells[next++ % 12], { frames, at: 0 }); }, stop: () => { on = false; } };
}

function chart(starter, bots) {
  const X = (i) => 34 + (i * 340) / 12, Y = (v) => 226 - v * 190;
  const make = (tag, attrs, text) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text) e.textContent = text; return e; };
  const out = [0, 0.5, 1].flatMap((v) => [make('line', { x1: 34, x2: 390, y1: Y(v), y2: Y(v), stroke: '#3d6487' }), make('text', { x: 0, y: Y(v) + 5, 'font-size': 13 }, `${v * 100}`)]);
  let best = starter, path = `M${X(0)} ${Y(starter)}`;
  out.push(make('circle', { cx: X(0), cy: Y(starter), r: 6, fill: '#fff6e3' }));
  bots.forEach((b, i) => {
    best = Math.max(best, b.report.winRate); path += `H${X(i + 1)}V${Y(best)}`;
    out.push(make('circle', { cx: X(i + 1), cy: Y(b.report.winRate), r: 5, fill: '#a9c3d6' }));
  });
  out.push(make('path', { d: path, fill: 'none', stroke: '#ff5a3c', 'stroke-width': 5 }), make('text', { x: 34, y: 254 }, `Starter ${pct(starter)}`), make('text', { x: 390, y: 254, 'text-anchor': 'end' }, `Best ${pct(best)}`));
  $('chart').replaceChildren(...out);
}

// Starts at once, so it is already working while the player reads their habits.
function startTraining(profile) {
  const frozen = structuredClone(profile), screen = wall(), bots = [];
  let starter = 0;
  const n = { writing: 0, written: 0, testing: 0, fights: 0, failed: 0 };
  const stage = (id, on, text) => { $(id).classList.toggle('on', on); $(id).lastElementChild.textContent = text; };
  const pipe = (picked = '') => {
    stage('p-scout', false, `${frozen.decisions} of your moves measured`);
    stage('p-create', n.writing > 0, `${n.written} bots written`);
    stage('p-gym', n.testing > 0, `${n.fights.toLocaleString('en')} fights run`);
    stage('p-judge', !!picked, picked || 'Picks by results, not by asking the AI');
  };
  pipe(); $('corner').hidden = true;
  $('toRematch').hidden = $('retry').hidden = true;
  $('trainTitle').textContent = 'Training your rival'; $('trainState').textContent = 'Testing the starter bot'; $('plan').textContent = ''; $('chart').replaceChildren();
  const words = post('/api/words', { profile: frozen }).catch(() => ({ style: null, voice: {} }));
  const result = train(frozen, {
    create: (b) => post('/api/bot', b),
    onEvent(e) {
      if (e.type === 'writing') n.writing++;
      if (e.type === 'testing') { n.writing--; n.written++; n.testing++; }
      if (e.type === 'bot') { n.testing--; n.fights += e.bot.report.fights; if (e.bot.report.error) n.failed++; }
      if (e.type === 'starter') n.fights += e.bot.report.fights;
      if (e.type === 'failed') { n.writing--; n.failed++; }
      pipe(e.type === 'best' ? `Keeps ${e.bot.name}, repairs the best two` : '');
      if (e.type === 'starter') { starter = e.bot.report.winRate; screen.add(e.bot.report.replays); chart(starter, bots); }
      if (e.type === 'round') $('trainState').textContent = `Round ${e.round} of 3: ${e.round === 1 ? 'writing four rivals' : 'repairing the best two'}`;
      if (e.type === 'bot') { bots.push(e.bot); screen.add(e.bot.report.replays); chart(starter, bots); }
      if (e.type === 'best') $('plan').textContent = `${e.bot.name}: ${e.bot.plan}`;
    },
  });
  result.catch(() => {});
  return { result, words, n, stop: screen.stop };
}

const recorded = async () => ({ ...(await (await fetch('recorded.json')).json()), recorded: true });

async function trainingScreen(profile, job) {
  show('training');
  for (;;) {
    let run;
    try {
      run = await job.result;
      $('trainTitle').textContent = `${run.best.name} is ready`;
      $('trainState').textContent = `Wins ${pct(run.after.winRate)} of ${run.after.fights} new simulated fights against a copy of you. The starter bot won ${pct(run.before.winRate)}.`;
      run.work = job.n;
      $('toRematch').firstChild.textContent = 'Fight your rival ';
    } catch {
      $('trainTitle').textContent = 'Model unreachable';
      $('trainState').textContent = 'You can fight a recorded rival instead. It was trained earlier on a simulated player, not on you.';
      $('toRematch').firstChild.textContent = 'Fight the recorded rival '; $('retry').hidden = false;
    }
    $('toRematch').hidden = false;
    if (run) {
      run.advice = coach(run.best.code, structuredClone(profile), habits(profile, adapter, 6));
      const job_ = job;
      run.advice.then(([a]) => {
        if (!a || $('training').hidden || job_ !== job) return;
        const tip = `${a.when}, don't ${adapter.say(a.move)}. ${adapter.say(a.instead)[0].toUpperCase() + adapter.say(a.instead).slice(1)} instead.`;
        $('corner').textContent = `Coach: ${tip}`; $('corner').hidden = false; speak(tip);
      });
    }
    const pick = await choose({ go: $('toRematch'), retry: $('retry') });
    job.stop();
    if (pick === 'go') return run ?? recorded();
    job = startTraining(profile);
  }
}

// One habit to break: the move to stop, the move to do, and the measured gain.
function fixCard(a) {
  const card = el('article', '', 'fix'), swap = el('div', '', 'swap'), gain = el('div', '', 'gain');
  const side = (tag, move, cls, color) => {
    const d = el('div', '', cls), canvas = el('canvas'), name = el('strong', adapter.say(move));
    canvas.dataset.move = move; canvas.dataset.color = color;
    if (cls === 'do' && adapter.keys[move]) name.append(el('kbd', adapter.keys[move]));
    d.append(el('em', tag), canvas, name); return d;
  };
  swap.append(side('STOP', a.move, 'stop', '#ff6a5f'), side('DO THIS', a.instead, 'do', '#3fd08a'));
  gain.append(el('b', `+${Math.round(a.gain)} health`), el('span', `per fight, tested on a copy of you in ${a.fights} fights`));
  card.append(el('h3', a.when), swap, gain);
  return card;
}

function report(result, run, words, advice) {
  show('report');
  const won = result.winner === 0, draw_ = result.winner === null, name = run.best.name;
  $('report').classList.toggle('won', won);
  $('reportTitle').textContent = won ? 'You win' : draw_ ? 'Draw' : 'You lose';
  $('reportSub').textContent = draw_ ? `You and ${name} finished level on ${result.health[0]} health.`
    : won ? `You beat ${name} with ${result.health[0]} health left.` : `${name} beat you with ${result.health[1]} health left.`;

  const { hits, baselineHits, total } = result.score;
  $('hitRate').textContent = pct(hits, total); $('baseRate').textContent = pct(baselineHits, total);
  $('tape').replaceChildren(...result.log.map((d, i) => {
    const tile = el('span', d.move, d.hit ? 'hit' : '');
    tile.style.setProperty('--c', MOVE_COLOR[d.move]); tile.style.animationDelay = `${400 + i * 45}ms`;
    return tile;
  }));

  const line = (label, v, color) => {
    const d = el('div', '', 'line'), t = el('div', '', 'track'), i = el('i');
    d.style.setProperty('--c', color); i.style.width = pct(v); t.append(i); d.append(el('span', label), el('strong', pct(v)), t);
    return d;
  };
  $('proof').replaceChildren(
    el('h3', 'What the harness added'),
    line('Starter bot', run.before.winRate, '#a9c3d6'), line('AI alone, first-try average', run.first, '#ff8a3c'), line('AI inside the harness', run.after.winRate, '#6ff0c2'),
    el('p', `Win rate against ${run.recorded ? 'a simulated player (recorded run)' : 'a copy of you'}, 300 new fights each. ${run.work ? `The AI wrote ${run.work.written} bots. Code ran ${run.work.fights.toLocaleString('en')} test fights and picked the winner.` : ''}`, 'dim small'));

  $('fixTitle').textContent = advice.length ? `${advice.length} ${advice.length === 1 ? 'habit' : 'habits'} to change` : 'No single fix found';
  $('style').replaceChildren(...(words.style ? [el('b', `${words.style.title}. `), words.style.text] : []));
  $('fixes').replaceChildren(...(advice.length ? advice.map(fixCard) : [el('p', 'Swapping one habit did not clearly help a copy of you against this rival. Mix up your moves and try again.', 'dim')]));
  $('code0').textContent = adapter.starterBot.toString(); $('code1').textContent = run.best.code;

  const pose = (i) => (draw_ ? 'idle' : result.winner === i ? 'win' : 'down');
  const f = [0, 1].map((i) => ({ x: i ? 790 : 610, y: 0, dir: i ? -1 : 1, act: pose(i), t: 0, hp: result.health[i] }));
  animate('report', (tick) => { draw($('podium'), { tick: calm ? 0 : tick, f }, { hero: true }); actOut($('fixes'), tick); });
}

function save(profile) {
  const a = el('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(profile)], { type: 'application/json' }));
  a.download = 'dayzero-profile.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// Fight 1, or a loaded profile that skips it.
function begin() {
  show('intro');
  return new Promise((ok) => {
    choose({ start: $('start') }).then(() => ok(null));
    $('load').onchange = async () => {
      try { const p = cleanProfile(JSON.parse(await $('load').files[0].text()), adapter); first = null; ok(p); }
      catch { $('introNote').textContent = 'That file is not a saved DayZero profile.'; }
      $('load').value = '';
    };
  });
}

async function session() {
  let profile = await begin(), title = 'I remember you', opening = null;
  while (!profile) {
    profile = emptyProfile(adapter.id);
    opening = await round({ profile, scoring: false, rival: 'Starter bot', decide: adapter.starterBot });
    title = opening.winner === 0 ? 'You won. I was watching.' : 'I was watching.';
    if (!profile.decisions) { $('introNote').textContent = 'You did not move, so there was nothing to learn. Try again.'; profile = await begin(); }
  }
  const tip = opening && adapter.tip(profile);
  scouting(profile, title);
  $('redo').hidden = !tip;
  let chose = false;
  if (tip) {
    $('scoutNote').textContent = tip;
    if (await choose({ redo: $('redo'), go: $('toTraining') }) === 'go') chose = true;
    else {
      profile = emptyProfile(adapter.id);
      opening = await round({ profile, scoring: false, rival: 'Starter bot', decide: adapter.starterBot });
      if (!profile.decisions) return;
      scouting(profile, opening.winner === 0 ? 'You won. I was watching.' : 'I was watching.'); $('redo').hidden = true;
    }
  }
  const job = startTraining(profile);
  if (!chose) await choose({ go: $('toTraining') });
  const run = await trainingScreen(profile, job);
  const words = await job.words;
  const advice = run.advice ?? coach(run.best.code, structuredClone(profile), habits(profile, adapter, 6));
  for (;;) {
    const bot = await liveBot(run.best.code);
    const result = await round({ profile, scoring: true, rival: run.recorded ? `${run.best.name} (recorded)` : run.best.name, decide: bot.decide, voice: words.voice });
    bot.close();
    report(result, run, words, await advice);
    if (location.hostname === '127.0.0.1') post('/api/test-log', { rounds: [opening, result], before: run.before.winRate, after: run.after.winRate, recorded: !!run.recorded }).catch(() => {});
    for (;;) {
      const pick = await choose({ again: $('again'), save: $('save'), restart: $('restart') });
      if (pick === 'save') { save(profile); continue; }
      if (pick === 'restart') return;
      break;
    }
  }
}

for (;;) await session();
