// Everything the harness knows about this game. scout.js, the Clone, the Gym
// and the Creator import only this interface. Another 1v1 game needs a new
// file like this one and nothing else.
import * as sim from '../sim.js';

export const id = 'fighter';
export const moves = sim.MOVES;
export const rest = 'idle'; // the move that means "doing nothing"
export const held = ['forward', 'back', 'block']; // last as long as they are held
export const ticksPerSecond = sim.TPS;
export const { init, step, isOver, result } = sim;

const CORNER = 110;
const cornered = (x) => x < CORNER || x > sim.ARENA - CORNER;

// What one player may see. The opponent is always DELAY ticks old.
export function observe(s, player) {
  const me = s.f[player], opp = sim.seenOpponent(s, player);
  return {
    me: { x: me.x, y: me.y, health: me.hp, action: me.act },
    opponent: { x: opp.x, y: opp.y, health: opp.hp, action: opp.act },
    distance: Math.abs(me.x - opp.x),
    timeLeft: (sim.ROUND_TICKS - s.tick) / sim.TPS,
    meCornered: cornered(me.x),
    opponentCornered: cornered(opp.x),
    canAct: sim.canAct(me),
    attackReady: me.cool === 0,
    started: me.started, // the move this player began on the last tick, or null
    random: s.random[player], // seeded, so fights can be replayed exactly
  };
}

const DOING = {
  idle: 'waiting', forward: 'approaching', back: 'retreating', block: 'blocking', guard: 'blocking',
  jump: 'airborne', airkick: 'airborne', punch: 'attacking', kick: 'attacking', throw: 'attacking',
  hit: 'stunned', down: 'stunned',
};

// Most important part first: Scout falls back by dropping parts from the end.
export function situationKey(v) {
  const range = v.distance <= 105 ? 'close' : v.distance <= 190 ? 'mid' : 'far';
  return [range, DOING[v.opponent.action], v.me.health <= 35 ? 'hurt' : 'healthy',
    v.meCornered ? 'cornered' : 'open'].join('|');
}

// Plain words for parts of a situationKey. Null means not worth mentioning.
const WORDS = {
  close: 'up close', mid: 'at kicking range', far: 'from far away', hurt: 'when low on health', cornered: 'with your back to the wall',
  waiting: 'when your opponent waits', approaching: 'when your opponent walks in', retreating: 'when your opponent backs off',
  blocking: 'when your opponent blocks', airborne: 'when your opponent jumps', attacking: 'when you are attacked', stunned: 'after you land a hit',
};
export function phrase(parts) {
  const words = parts.map((p) => WORDS[p]);
  if (words.some((w) => !w)) return null;
  const text = words.join(', ');
  return text[0].toUpperCase() + text.slice(1);
}

// How each move reads after "you" or "you'll".
const SAY = { idle: 'wait', forward: 'walk forward', back: 'back off' };
export const keys = { punch: 'J', kick: 'K', throw: 'L', block: 'S', jump: 'W' };
export const say = (move) => SAY[move] ?? move;

export function describe() {
  const a = sim.ATTACKS;
  const row = (n) => `${n}: startup ${a[n].startup}, active ${a[n].active}, recovery ${a[n].recovery} ticks, reach ${a[n].reach}, damage ${a[n].damage}`;
  return `A 1v1 fighting game at ${sim.TPS} ticks per second. The arena is ${sim.ARENA} wide. Each fighter has ${sim.MAX_HP} health. A round lasts ${sim.ROUND_TICKS / sim.TPS} seconds; most health wins.
Moves: ${moves.join(', ')}.
forward walks ${sim.WALK.forward} per tick toward the opponent, back walks ${sim.WALK.back} away. block stops punch, kick and air kicks (1 chip damage) but loses to throw. jump avoids throw and passes over punch and kick near its top; it travels forward or back if you were walking that way. punch or kick while airborne becomes an air kick (reach ${a.airkick.reach}, damage ${a.airkick.damage}).
${['punch', 'kick', 'throw'].map(row).join('\n')}
A new move only starts when state.canAct is true. After a ground attack there is a ${sim.COOLDOWN} tick cooldown; punch, kick and throw do nothing until state.attackReady is true. Air kicks are the exception.
state = { me: {x, y, health, action}, opponent: {x, y, health, action}, distance, timeLeft (seconds), meCornered, opponentCornered, canAct, attackReady, started, random (0 to 1, use this instead of Math.random) }.
action is a move name, or: airkick, hit (stunned), down (thrown, cannot be hit), guard (block stun).
The opponent you see is ${sim.DELAY} ticks old, so you cannot react to a punch. Anticipate habits instead.`;
}

// Shown after the first fight if the player missed something basic.
export function tip(profile) {
  const used = profile.groups[''] ?? {};
  return used.punch || used.kick || used.throw ? null : 'You never attacked. Use J to punch, K to kick and L to throw, then fight again.';
}

// The deliberately weak first opponent. Same contract as every other bot.
export function starterBot(state, memory) {
  memory.wait = (memory.wait ?? 40) - 1;
  if (memory.wait > 0) return memory.move ?? 'idle';
  const r = state.random, far = state.distance > 150;
  const move = far ? (r < 0.6 ? 'forward' : r < 0.7 ? 'jump' : 'idle')
    : r < 0.16 ? 'punch' : r < 0.3 ? 'kick' : r < 0.36 ? 'throw' : r < 0.5 ? 'block' : r < 0.72 ? 'back' : 'idle';
  memory.move = move;
  memory.wait = far ? 18 : 26;
  return move;
}
