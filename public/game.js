// Keyboard and the live fight loop.
import { TPS } from './sim.js';
import { draw } from './art.js';

const TICK = 1000 / TPS;
const ALSO = { ArrowLeft: 'KeyA', ArrowRight: 'KeyD', ArrowUp: 'KeyW', ArrowDown: 'KeyS', KeyZ: 'KeyJ', KeyX: 'KeyK', KeyC: 'KeyL' };
const PRESS = { KeyJ: 'punch', KeyK: 'kick', KeyL: 'throw', KeyW: 'jump' };
const USED = new Set([...Object.keys(PRESS), 'KeyA', 'KeyD', 'KeyS']);
const BUFFER = 20; // a press slightly too early still counts, for this many ticks

export class Keyboard {
  constructor() {
    this.down = new Set(); this.queue = null;
    addEventListener('keydown', (e) => {
      const code = ALSO[e.code] ?? e.code;
      if (!USED.has(code) || e.metaKey || e.ctrlKey) return;
      e.preventDefault();
      if (e.repeat) return;
      this.down.add(code);
      if (PRESS[code]) this.queue = { move: PRESS[code], left: BUFFER };
    });
    addEventListener('keyup', (e) => this.down.delete(ALSO[e.code] ?? e.code));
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

// Runs one round. `bot` is (view, memory) => move. If onTick returns true the
// picture slows briefly so people can see what happened; the rules and the
// tick order stay the same. Resolves when the round is over.
export function playRound({ adapter, canvas, keys, seed, bot, watcher, onTick, onKeys, ready = 110 }) {
  const s = adapter.init(seed), memory = {}, sparks = [];
  keys.reset();
  return new Promise((done) => {
    let last = null, owed = 0, countdown = ready, ending = 0, shake = 0, slowUntil = 0;
    let from = s.f.map(({ x, y }) => ({ x, y }));
    const tick = (now) => {
      from = s.f.map(({ x, y }) => ({ x, y }));
      if (countdown > 0) { countdown--; return; }
      if (adapter.isOver(s)) { ending++; return; }
      // Order matters: the prediction is locked before the keyboard is read.
      const locked = watcher.before(adapter.observe(s, 0));
      const move = keys.read(s.f[0].dir);
      adapter.step(s, move, bot(adapter.observe(s, 1), memory));
      const decision = watcher.after(adapter.observe(s, 0));
      keys.used(s.f[0].act);
      for (const e of s.events) { sparks.push({ ...e, age: 0 }); shake = e.type === 'block' ? 5 : 12; }
      if (onTick?.({ state: s, locked, decision })) slowUntil = now + 650;
    };
    const frame = (now) => {
      const passed = last === null ? 0 : now - last; last = now;
      owed = Math.min(owed + passed * (now < slowUntil ? 0.3 : 1), 100);
      while (owed >= TICK) { tick(now); owed -= TICK; shake = Math.max(0, shake - 1); for (const p of sparks) p.age++; }
      while (sparks[0]?.age > 26) sparks.shift();
      const over = adapter.isOver(s);
      const message = countdown > 30 ? 'READY' : countdown > 0 ? 'FIGHT!' : over ? (s.f[0].hp <= 0 || s.f[1].hp <= 0 ? 'K.O.' : 'TIME') : '';
      draw(canvas, s, { sparks, message, shake, alpha: owed / TICK, from });
      onKeys?.(keys.down);
      if (ending > 60) return done({ ...adapter.result(s), log: watcher.log });
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
}
