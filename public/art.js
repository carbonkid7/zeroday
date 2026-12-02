// All drawing. Original characters and scenery, drawn in code.
import { ARENA, ATTACKS } from './sim.js';

const FLOOR = 340, LEFT = -400, TOP = -320, WIDE = 1800, HIGH = 800;
export const LOOK = [
  { gi: '#2f7df6', dark: '#1a4fae', belt: '#ffc233', band: '#ffc233', hair: '#2a1a14' },
  { gi: '#f0452e', dark: '#a32417', belt: '#1c1c28', band: '#f7f2e6', hair: '#141420' },
];
const SKIN = '#c98d62', SKIN_DARK = '#a06c47', LINE = '#14182b';

let scene;
function backdrop() {
  if (scene) return scene;
  scene = document.createElement('canvas'); scene.width = WIDE * 1.5; scene.height = HIGH * 1.5;
  const c = scene.getContext('2d'); c.scale(1.5, 1.5); c.translate(-LEFT, -TOP);
  const fill = (color, pts) => { c.fillStyle = color; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fill(); };
  const sky = c.createLinearGradient(0, TOP, 0, FLOOR);
  [['#17406d', 0], ['#2f86a6', 0.4], ['#f7b267', 0.75], ['#ff7b54', 1]].forEach(([k, at]) => sky.addColorStop(at, k));
  c.fillStyle = sky; c.fillRect(LEFT, TOP, WIDE, HIGH);
  const glow = c.createRadialGradient(640, 130, 30, 640, 130, 300);
  glow.addColorStop(0, 'rgba(255,240,190,.95)'); glow.addColorStop(0.24, 'rgba(255,225,150,.5)'); glow.addColorStop(1, 'rgba(255,200,120,0)');
  c.fillStyle = glow; c.fillRect(300, -200, 700, 640);
  c.fillStyle = '#fff3c9'; c.beginPath(); c.arc(640, 130, 68, 0, 7); c.fill();
  c.fillStyle = 'rgba(255,255,255,.5)';
  for (const [x, y, r] of [[-120, -40, 34], [180, 20, 26], [420, -110, 40], [900, -60, 34], [1180, 10, 28]]) for (let i = -2; i < 3; i++) { c.beginPath(); c.ellipse(x + i * r, y + Math.abs(i) * 6, r * 1.1, r * 0.42, 0, 0, 7); c.fill(); }
  const hills = (color, base, size, step, shift) => { const p = [[LEFT, FLOOR]]; for (let x = LEFT; x <= LEFT + WIDE; x += step) p.push([x, base - size * (0.5 + 0.5 * Math.sin(x / 90 + shift) * Math.cos(x / 210 + shift * 2))]); p.push([LEFT + WIDE, FLOOR]); fill(color, p); };
  hills('#b5688a', 240, 130, 12, 1); hills('#7a4b86', 280, 100, 12, 3); hills('#3e3f78', 318, 70, 12, 5);
  // Temple gate and hall
  const roof = (x, y, w, h) => { c.fillStyle = '#1f5f5b'; c.beginPath(); c.moveTo(x - w / 2 - 26, y + 4); c.quadraticCurveTo(x - w / 4, y - 6, x - w / 5, y - h); c.lineTo(x + w / 5, y - h); c.quadraticCurveTo(x + w / 4, y - 6, x + w / 2 + 26, y + 4); c.lineTo(x + w / 2, y + 14); c.lineTo(x - w / 2, y + 14); c.fill(); c.fillStyle = '#ffc233'; c.fillRect(x - w / 2, y + 11, w, 4); };
  for (const x of [60, 960]) {
    c.fillStyle = '#8d2b23'; c.fillRect(x - 95, 190, 190, 150); c.fillStyle = '#ffd98a';
    for (let i = 0; i < 4; i++) { c.fillRect(x - 82 + i * 43, 220, 34, 84); }
    c.strokeStyle = '#5d1b18'; c.lineWidth = 3;
    for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(x - 65 + i * 43, 220); c.lineTo(x - 65 + i * 43, 304); c.moveTo(x - 82 + i * 43, 262); c.lineTo(x - 48 + i * 43, 262); c.stroke(); }
    roof(x, 186, 250, 46); c.fillStyle = '#8d2b23'; c.fillRect(x - 52, 108, 104, 36); roof(x, 108, 150, 40);
  }
  // Lanterns on a rope
  c.strokeStyle = '#2a2140'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(60, 66); c.quadraticCurveTo(510, 170, 960, 66); c.stroke();
  for (let i = 1; i < 8; i++) {
    const t = i / 8, x = 60 + 900 * t, y = 66 + 2 * t * (1 - t) * 104, g = c.createRadialGradient(x, y + 20, 3, x, y + 20, 40);
    g.addColorStop(0, 'rgba(255,220,120,.8)'); g.addColorStop(1, 'rgba(255,180,80,0)'); c.fillStyle = g; c.fillRect(x - 40, y - 20, 80, 80);
    c.fillStyle = i % 2 ? '#ff5a3c' : '#ffc233'; c.beginPath(); c.ellipse(x, y + 20, 13, 16, 0, 0, 7); c.fill(); c.fillStyle = '#2a2140'; c.fillRect(x - 7, y + 2, 14, 4); c.fillRect(x - 7, y + 34, 14, 4);
  }
  // Wooden floor in perspective
  const wood = c.createLinearGradient(0, FLOOR - 24, 0, FLOOR + 130); wood.addColorStop(0, '#c9763f'); wood.addColorStop(1, '#6e3520');
  c.fillStyle = wood; c.fillRect(LEFT, FLOOR - 24, WIDE, HIGH);
  c.strokeStyle = 'rgba(70,28,16,.55)'; c.lineWidth = 2;
  for (let i = -24; i <= 24; i++) { c.beginPath(); c.moveTo(500 + i * 46, FLOOR - 24); c.lineTo(500 + i * 110, FLOOR + 160); c.stroke(); }
  c.fillStyle = '#ffdf9e'; c.fillRect(LEFT, FLOOR - 26, WIDE, 4);
  return scene;
}

const camera = { x: 500, w: 900 };

// fx: { sparks, message, shake, alpha, from }. mini draws a small Gym replay.
export function draw(canvas, s, { sparks = [], message = '', shake = 0, alpha = 1, from = null, mini = false, hero = false } = {}) {
  const c = canvas.getContext('2d'), dpr = Math.min(2, devicePixelRatio || 1);
  const w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
  if (!w || !h) return;
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  const at = s.f.map((f, i) => (from ? { x: from[i].x + (f.x - from[i].x) * alpha, y: from[i].y + (f.y - from[i].y) * alpha } : f));
  let view = { x: 500, w: Math.max(ARENA, (mini ? 380 : 480) * w / h) };
  if (hero) view = { x: 500, w: 270 * w / h };
  else if (!mini) {
    const want = Math.max(480 * w / h, Math.min(1000, Math.abs(at[0].x - at[1].x) + 440));
    camera.w += (want - camera.w) * 0.06; camera.x += ((at[0].x + at[1].x) / 2 - camera.x) * 0.1;
    const half = camera.w / 2; camera.x = half > 560 ? 500 : Math.min(1060 - half, Math.max(half - 60, camera.x));
    view = camera;
  }
  const k = w / view.w, below = mini || hero ? 40 : 108;
  const jolt = shake > 0 ? Math.sin(shake * 2.4) * shake * 0.6 : 0;
  c.setTransform(k, 0, 0, k, w / 2 - view.x * k + jolt * k, h - (FLOOR + below) * k);
  c.drawImage(backdrop(), LEFT, TOP, WIDE, HIGH);
  for (const i of [1, 0]) person(c, s.f[i], at[i], LOOK[i], s.tick);
  for (const p of sparks) spark(c, p);
  c.setTransform(1, 0, 0, 1, 0, 0);
  if (mini) {
    s.f.forEach((f, i) => { const full = w * 0.46, x = i ? w * 0.51 : w * 0.03; c.fillStyle = 'rgba(12,20,40,.7)'; c.fillRect(x, h * 0.05, full, h * 0.08); c.fillStyle = LOOK[i].gi; const len = full * f.hp / 100; c.fillRect(i ? x : x + full - len, h * 0.05, len, h * 0.08); });
  } else if (message) {
    const size = h * 0.17; c.font = `900 ${size}px "Avenir Next Condensed", "Arial Narrow", Impact, sans-serif`; c.textAlign = 'center';
    c.lineJoin = 'round'; c.lineWidth = size * 0.16; c.strokeStyle = LINE; c.strokeText(message, w / 2, h * 0.46); c.fillStyle = '#ffc233'; c.fillText(message, w / 2, h * 0.46);
  }
}

function spark(c, p) {
  const t = p.age / 26; if (t >= 1) return;
  const blocked = p.type === 'block', x = p.x, y = FLOOR - p.y;
  c.save(); c.globalAlpha = 1 - t; c.translate(x, y);
  c.fillStyle = blocked ? '#9fe6ff' : '#fff3c9'; c.strokeStyle = blocked ? '#2f86a6' : '#ff5a3c'; c.lineWidth = 4;
  const r = 14 + t * 46; c.beginPath();
  for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8 + 0.2, d = i % 2 ? r * 0.45 : r; c.lineTo(Math.cos(a) * d, Math.sin(a) * d); }
  c.closePath(); c.stroke(); c.fill(); c.restore();
  c.save(); c.globalAlpha = Math.min(1, 2 - 2 * t); c.font = '900 30px "Avenir Next Condensed", "Arial Narrow", sans-serif'; c.textAlign = 'center';
  const text = blocked ? 'BLOCK' : `-${p.damage}`; c.lineWidth = 7; c.lineJoin = 'round'; c.strokeStyle = LINE; c.strokeText(text, x, y - 46 - t * 34); c.fillStyle = blocked ? '#9fe6ff' : '#fff'; c.fillText(text, x, y - 46 - t * 34); c.restore();
}

// Hand and foot targets from the hip, facing right, y up.
function pose(f, tick) {
  const a = ATTACKS[f.act];
  const out = !a ? 0 : f.t < a.startup ? (f.t / a.startup) * 0.3 : f.t < a.startup + a.active ? 1 : Math.max(0, 1 - (f.t - a.startup - a.active) / (a.recovery || 1));
  const stride = Math.sin(tick / 4.5), breathe = Math.sin(tick / 12) * 2;
  switch (f.act) {
    case 'forward': case 'back': return { hands: [[34, 50], [24, 40]], feet: [[stride * 28, -66 + Math.max(0, Math.cos(tick / 4.5)) * 10], [-stride * 28, -66 + Math.max(0, -Math.cos(tick / 4.5)) * 10]], lean: f.act === 'forward' ? 10 : -6 };
    case 'jump': return { hands: [[34, 66], [-30, 62]], feet: [[20, -38], [-14, -46]], lean: 4 };
    case 'airkick': return { hands: [[10, 48], [-32, 56]], feet: [[70, -28], [-6, -34]], lean: -10 };
    case 'punch': return { hands: [[24 + 70 * out, 54], [14, 40]], feet: [[32, -66], [-30, -66]], lean: 6 + 12 * out, lunge: 14 * out };
    case 'kick': return { hands: [[14, 48], [-26, 50]], feet: [[18 + 70 * out, -66 + 84 * out], [-14, -66]], lean: -20 * out, lunge: 48 * out };
    case 'throw': return { hands: [[26 + 46 * out, 62], [26 + 46 * out, 36]], feet: [[34, -66], [-30, -66]], lean: 18 * out, lunge: 16 * out };
    case 'block': case 'guard': return { hands: [[30, 72], [32, 52]], feet: [[26, -62], [-28, -62]], lean: -8 };
    case 'hit': return { hands: [[-8, 30], [-34, 40]], feet: [[26, -66], [-22, -66]], lean: -28, hurt: true };
    case 'down': return { hands: [[40, 60], [-30, 40]], feet: [[16, -66], [-12, -62]], lean: 0, hurt: true };
    case 'win': return { hands: [[30, 112 + breathe * 2], [-26, 112 - breathe * 2]], feet: [[24, -66], [-24, -66]], lean: 0 };
    default: return { hands: [[34, 54 + breathe], [24, 42 + breathe]], feet: [[26, -66], [-26, -66]], lean: 4 };
  }
}

// Elbow or knee position for a two-part limb.
function joint([ax, ay], [bx, by], len, bend) {
  let dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy) || 1;
  if (d > len * 2) { bx = ax + (dx / d) * len * 2; by = ay + (dy / d) * len * 2; dx = bx - ax; dy = by - ay; d = len * 2; }
  const h = Math.sqrt(Math.max(0, len * len - (d * d) / 4));
  return [[(ax + bx) / 2 - (dy / d) * h * bend, (ay + by) / 2 + (dx / d) * h * bend], [bx, by]];
}

function person(c, f, at, look, tick) {
  const p = pose(f, tick);
  c.save();
  c.fillStyle = 'rgba(40,10,10,.35)'; c.beginPath(); c.ellipse(at.x, FLOOR + 6, Math.max(18, 46 - at.y / 6), 8, 0, 0, 7); c.fill();
  c.translate(at.x, FLOOR - at.y - 66); c.scale(f.dir, -1);
  if (f.act === 'down') { c.translate(-10, -48); c.rotate(1.45); }
  c.translate(p.lunge ?? 0, 0); c.lineCap = c.lineJoin = 'round';
  const stroke = (pts, width, color) => { for (const [lw, col] of [[width + 6, LINE], [width, color]]) { c.lineWidth = lw; c.strokeStyle = col; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); } };
  const ball = (x, y, r, color) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = color; c.fill(); c.lineWidth = 3; c.strokeStyle = LINE; c.stroke(); };
  const neck = [p.lean, 62], shoulder = [p.lean * 0.9, 54];
  const leg = (foot, color) => { const [knee, end] = joint([0, 2], foot, 37, 1); stroke([[0, 2], knee, end], 19, color); stroke([end, [end[0] + 13, end[1] + 1]], 9, SKIN_DARK); };
  const arm = (hand, color) => { const [elbow, end] = joint(shoulder, hand, 34, -1); stroke([shoulder, elbow], 15, color); stroke([elbow, end], 11, SKIN); ball(...end, 9.5, look.band); };
  arm(p.hands[1], look.dark); leg(p.feet[1], look.dark);
  // Torso: wide at the shoulders, with a lapel and belt
  c.beginPath(); c.moveTo(-15, -4); c.lineTo(neck[0] - 23, 56); c.quadraticCurveTo(neck[0], 68, neck[0] + 22, 56); c.lineTo(15, -4); c.closePath();
  c.fillStyle = look.gi; c.fill(); c.lineWidth = 3.5; c.strokeStyle = LINE; c.stroke();
  c.beginPath(); c.moveTo(neck[0] - 3, 63); c.lineTo(neck[0] + 15, 61); c.lineTo(p.lean * 0.5 + 6, 32); c.closePath(); c.fillStyle = SKIN; c.fill();
  c.lineWidth = 4; c.strokeStyle = look.dark; c.beginPath(); c.moveTo(neck[0] - 4, 63); c.lineTo(p.lean * 0.4 + 7, 28); c.lineTo(5, 6); c.stroke();
  leg(p.feet[0], look.gi);
  stroke([[-14, 5], [14, 5]], 8, look.belt); stroke([[10, 4], [16 + Math.sin(tick / 9) * 4, -18]], 5, look.belt);
  // Head
  const hx = neck[0] + 5, hy = 84, wave = Math.sin(tick / 7) * 5;
  stroke([[hx - 14, hy + 6], [hx - 34, hy + 2 + wave], [hx - 50, hy - 5 - wave]], 5, look.band);
  stroke([neck, [hx - 1, hy - 8]], 10, SKIN_DARK); ball(hx, hy, 19, SKIN);
  c.beginPath(); c.arc(hx, hy, 19, 0.35, 3.75); c.quadraticCurveTo(hx - 4, hy + 8, hx + 18, hy + 7); c.fillStyle = look.hair; c.fill();
  stroke([[hx - 17, hy + 6], [hx + 17, hy + 7]], 4, look.band);
  c.fillStyle = '#fff'; c.beginPath(); c.ellipse(hx + 10, hy - 1, 5, p.hurt ? 1.5 : 3.8, 0, 0, 7); c.fill();
  c.fillStyle = LINE; c.beginPath(); c.arc(hx + 12, hy - 1, p.hurt ? 1 : 2.2, 0, 7); c.fill();
  c.lineWidth = 2.5; c.strokeStyle = LINE; c.beginPath(); c.moveTo(hx + 8, hy - 11); c.lineTo(hx + 15, hy - (p.hurt ? 13 : 10)); c.stroke();
  arm(p.hands[0], look.gi);
  c.restore();
}

// The player's fighter acting out one move, on that move's colour.
export const MOVE_COLOR = { punch: '#ffc233', kick: '#ff8a3c', throw: '#ff5f9e', block: '#57c8ff', jump: '#6ff0c2', forward: '#7aa5ff', back: '#b79bff' };
export function portrait(canvas, move, tick, still, color = MOVE_COLOR[move]) {
  const c = canvas.getContext('2d'), dpr = Math.min(2, devicePixelRatio || 1), w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
  if (!w || !h) return;
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = color; c.fillRect(0, 0, w, h);
  c.fillStyle = 'rgba(255,255,255,.22)';
  for (let i = -1; i < 6; i++) { c.beginPath(); c.moveTo(w * i * 0.22, h); c.lineTo(w * i * 0.22 + w * 0.1, h); c.lineTo(w * i * 0.22 + w * 0.1 + h * 0.6, 0); c.lineTo(w * i * 0.22 + h * 0.6, 0); c.fill(); }
  const a = ATTACKS[move], k = h / (move === 'jump' ? 245 : 205), total = a ? a.startup + a.active + a.recovery : 0;
  const beat = tick % 75, f = { act: move, t: 0, dir: 1 }, at = { x: 0, y: 0 };
  if (a) { f.t = still ? a.startup + 1 : beat; if (!still && beat >= total) f.act = 'idle'; }
  if (move === 'jump') { const t = still ? 0.5 : Math.min(1, beat / 38); at.y = 4 * t * (1 - t) * 62; if (t === 1) f.act = 'idle'; }
  c.setTransform(k, 0, 0, k, w * 0.42, h - (FLOOR + 18) * k);
  person(c, f, at, LOOK[0], tick);
}
