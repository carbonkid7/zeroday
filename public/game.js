// Drawing, keyboard and the live fight loop.
import { ARENA, ATTACKS, TPS } from './sim.js';

const TICK = 1000 / TPS;
const PRESS = { KeyJ: 'punch', KeyK: 'kick', KeyL: 'throw', KeyW: 'jump' };
const USED = new Set([...Object.keys(PRESS), 'KeyA', 'KeyD', 'KeyS']);
const BUFFER = 9; // a press slightly too early still counts, for this many ticks

export class Keyboard {
  constructor() {
    this.down = new Set(); this.queue = null;
    addEventListener('keydown', (e) => {
      if (!USED.has(e.code) || e.metaKey || e.ctrlKey) return;
      e.preventDefault();
      if (e.repeat) return;
      this.down.add(e.code);
      if (PRESS[e.code]) this.queue = { move: PRESS[e.code], left: BUFFER };
    });
    addEventListener('keyup', (e) => this.down.delete(e.code));
    addEventListener('blur', () => this.reset());
  }
  reset() { this.down.clear(); this.queue = null; }
  read(dir) {
    if (this.queue) {
      if (this.queue.left-- > 0) return this.queue.move;
      this.queue = null;
    }
    if (this.down.has('KeyS')) return 'block';
    const x = this.down.has('KeyD') - this.down.has('KeyA');
    return x === 0 ? 'idle' : x === dir ? 'forward' : 'back';
  }
  used(act) { if (this.queue && (act === this.queue.move || act === 'airkick')) this.queue = null; }
}

// Runs one round. `bot` is (view, memory) => move. Resolves when it is over.
export function playRound({ adapter, canvas, keys, seed, bot, watcher, onTick }) {
  const s = adapter.init(seed), memory = {}, sparks = [];
  keys.reset();
  return new Promise((done) => {
    let last = null, owed = 0, countdown = 90, ending = 0;
    const tick = () => {
      if (countdown > 0) { countdown--; return; }
      if (adapter.isOver(s)) { ending++; return; }
      // Order matters: the prediction is locked before the keyboard is read.
      const locked = watcher.before(adapter.observe(s, 0));
      const move = keys.read(s.f[0].dir);
      adapter.step(s, move, bot(adapter.observe(s, 1), memory));
      const decision = watcher.after(adapter.observe(s, 0));
      keys.used(s.f[0].act);
      for (const e of s.events) sparks.push({ ...e, age: 0 });
      onTick?.({ state: s, locked, decision });
    };
    const frame = (now) => {
      owed = Math.min(owed + (last === null ? 0 : now - last), 100); last = now;
      while (owed >= TICK) { tick(); owed -= TICK; for (const p of sparks) p.age++; }
      while (sparks[0]?.age > 16) sparks.shift();
      draw(canvas, s, sparks, countdown, adapter.isOver(s));
      if (ending > 70) return done({ ...adapter.result(s), log: watcher.log });
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
}

const VIEW_H = 400, FLOOR = 340;

export function draw(canvas, s, sparks = [], countdown = 0, over = false, mini = false) {
  const c = canvas.getContext('2d'), dpr = devicePixelRatio || 1;
  const w = canvas.clientWidth * dpr, h = canvas.clientHeight * dpr;
  if (canvas.width !== Math.round(w) || canvas.height !== Math.round(h)) { canvas.width = w; canvas.height = h; }
  const k = Math.min(w / ARENA, h / VIEW_H);
  c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, w, h);
  c.setTransform(k, 0, 0, k, (w - ARENA * k) / 2, h - VIEW_H * k);
  c.fillStyle = '#2b231d'; c.fillRect(0, FLOOR, ARENA, VIEW_H - FLOOR);
  c.fillStyle = '#5a4737'; c.fillRect(0, FLOOR, ARENA, 3);
  for (let x = 100; x < ARENA; x += 100) c.fillRect(x, FLOOR + 3, 1, 14);
  c.fillRect(0, 60, 4, FLOOR - 60); c.fillRect(ARENA - 4, 60, 4, FLOOR - 60);
  body(c, s.f[1], '#ff4f3d', s.tick); body(c, s.f[0], '#ffb224', s.tick);
  for (const p of sparks) {
    const r = 8 + p.age * 3;
    c.globalAlpha = Math.max(0, 1 - p.age / 16); c.strokeStyle = p.type === 'block' ? '#9fc7ff' : '#fff'; c.lineWidth = 5;
    c.beginPath();
    for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.3; c.moveTo(p.x + Math.cos(a) * r * 0.5, FLOOR - p.y + Math.sin(a) * r * 0.5); c.lineTo(p.x + Math.cos(a) * r, FLOOR - p.y + Math.sin(a) * r); }
    c.stroke(); c.globalAlpha = 1;
  }
  if (mini) {
    s.f.forEach((f, i) => { c.fillStyle = i ? '#ff4f3d' : '#ffb224'; const len = f.hp * 4.4; c.fillRect(i ? ARENA - 30 - len : 30, 20, len, 26); });
    return;
  }
  const word = countdown > 25 ? 'Ready' : countdown > 0 ? 'Fight' : over ? (s.f[0].hp <= 0 || s.f[1].hp <= 0 ? 'K.O.' : 'Time') : '';
  if (word) { c.fillStyle = '#f6ead9'; c.textAlign = 'center'; c.font = '800 90px "Avenir Next Condensed", "Arial Narrow", sans-serif'; c.fillText(word, ARENA / 2, 130); }
}

// Limb ends relative to the hip, facing right, y up: [hands, feet, head lean].
function pose(f, tick) {
  const swing = Math.sin(tick / 5) * 22, a = ATTACKS[f.act];
  const out = a ? (f.t < a.startup ? f.t / a.startup * 0.35 : f.t < a.startup + a.active ? 1 : Math.max(0, 1 - (f.t - a.startup - a.active) / (a.recovery || 1))) : 0;
  switch (f.act) {
    case 'forward': case 'back': return { hands: [[30, 48], [18, 40]], feet: [[swing, -62], [-swing, -62]], lean: f.act === 'forward' ? 8 : -6 };
    case 'jump': return { hands: [[28, 60], [-22, 62]], feet: [[16, -34], [-14, -42]], lean: 4 };
    case 'airkick': return { hands: [[8, 46], [-24, 50]], feet: [[66, -30], [-12, -30]], lean: -8 };
    case 'punch': return { hands: [[26 + 62 * out, 52], [16, 38]], feet: [[24, -62], [-24, -62]], lean: 12 * out };
    case 'kick': return { hands: [[14, 44], [-20, 46]], feet: [[10 + 116 * out, -62 + 76 * out], [-14, -62]], lean: -16 * out };
    case 'throw': return { hands: [[24 + 44 * out, 58], [24 + 44 * out, 30]], feet: [[26, -62], [-24, -62]], lean: 16 * out };
    case 'block': case 'guard': return { hands: [[26, 66], [28, 44]], feet: [[20, -58], [-24, -58]], lean: -6 };
    case 'hit': return { hands: [[-6, 30], [-24, 34]], feet: [[22, -62], [-18, -62]], lean: -24 };
    default: return { hands: [[28, 50 + Math.sin(tick / 14) * 2], [18, 40]], feet: [[20, -62], [-20, -62]], lean: 2 };
  }
}

function body(c, f, color, tick) {
  c.save();
  c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.ellipse(f.x, FLOOR + 5, 40 - f.y / 8, 7, 0, 0, 7); c.fill();
  c.translate(f.x, FLOOR - f.y - 62); c.scale(f.dir, -1);
  if (f.act === 'down') { c.translate(0, -46); c.rotate(1.45); }
  const p = pose(f, tick), neck = [p.lean, 62];
  c.lineCap = c.lineJoin = 'round'; c.strokeStyle = c.fillStyle = color;
  const limb = (from, to, bend, width) => {
    c.lineWidth = width; c.beginPath(); c.moveTo(...from);
    c.quadraticCurveTo((from[0] + to[0]) / 2 + bend, (from[1] + to[1]) / 2 + (bend < 0 ? -6 : 4), ...to); c.stroke();
  };
  c.globalAlpha = 0.65; limb([0, 0], p.feet[1], 8, 15); limb(neck, p.hands[1], -8, 11); c.globalAlpha = 1;
  c.lineWidth = 27; c.beginPath(); c.moveTo(0, 4); c.lineTo(neck[0], 50); c.stroke();
  limb([0, 0], p.feet[0], 9, 16); limb(neck, p.hands[0], -8, 12);
  c.beginPath(); c.arc(neck[0] + 4, 86, 17, 0, 7); c.fill();
  c.fillStyle = '#14110f'; c.fillRect(neck[0] + 7, 86, 13, 5);
  c.beginPath(); c.arc(p.hands[0][0], p.hands[0][1], 9, 0, 7); c.fillStyle = '#f6ead9'; c.fill();
  c.restore();
}
