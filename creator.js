// Creator: writes and repairs rival bots. Builds its prompt from the adapter's
// description, Scout's statistics and the Gym's report.
import { ask } from './llm.js';
import { habits } from './public/scout.js';

const ANGLES = [
  'Punish their most common move in each situation. Commit to the counter before they act.',
  'Be patient. Hold the range where their habits hurt them most, let them commit, then counter during their recovery.',
  'Apply constant pressure at the range where their defence is most predictable.',
  'Mix two counters per situation using state.random, weighted by how often they make each move.',
];
const ALLOWED = 7000;

const check = (d) => {
  if (typeof d.code !== 'string' || !/function\s+decide\s*\(/.test(d.code)) return 'code must contain function decide(state, memory)';
  if (d.code.length > ALLOWED) return `code must be under ${ALLOWED} characters`;
  if (typeof d.name !== 'string' || typeof d.plan !== 'string') return 'name and plan must be strings';
};

export async function createBot({ adapter, profile, angle = 0, previous = null, options }) {
  const lines = habits(profile, adapter, 14).map((h) => `- ${h.text} (${h.count} of ${h.total})`);
  const mix = Object.entries(profile.groups[''] ?? {}).sort((a, b) => b[1] - a[1]).map(([m, n]) => `${m} ${Math.round((100 * n) / profile.decisions)}%`);
  const prompt = `You write bots for a game. Your bot must beat one specific opponent by exploiting how they play.

GAME
${adapter.describe()}

THE OPPONENT'S MEASURED HABITS (from ${profile.decisions} decisions)
Overall: ${mix.join(', ')}
${lines.join('\n') || '- Too little data for specific habits.'}

BOT CONTRACT
function decide(state, memory) is called every tick and returns one move name: ${adapter.moves.join(', ')}.
memory is an object that persists for one round. Keep returning a move to hold it. Attacks start only when state.canAct is true.
Plain JavaScript, no imports, no network, no timers, no Math.random. It must never throw and must return quickly. Keep it under 70 lines.

${previous ? `YOUR PREVIOUS BOT
${previous.code}

RESULT OF ${previous.report.fights} SIMULATED FIGHTS AGAINST A COPY OF THIS OPPONENT
${previous.report.text}

Fix what is losing health and keep what works. Change the plan if the win rate is under 50%. ${ANGLES[angle % ANGLES.length]}` : `APPROACH\n${ANGLES[angle % ANGLES.length]}`}

Reply with only JSON: {"name": "two-word fighter name", "plan": "one plain sentence: which habit this exploits and how", "code": "the JavaScript"}`;
  const { name, plan, code } = await ask(prompt, check, options);
  return { name: name.slice(0, 40), plan: plan.slice(0, 240), code };
}
