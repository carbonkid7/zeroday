// The only place AI-written code runs. The server gives this file its own
// security policy: eval is allowed here and nowhere else, and all network
// access is blocked. The page ends the worker if it hangs.
import * as adapter from './adapters/fighter.js';
import { trial, advise } from './gym.js';
import { seeded } from './scout.js';

Math.random = seeded(1); // keeps every trial repeatable
const compile = (code) => new Function(`"use strict";\n${code}\nreturn decide;`)();
let live = null;

onmessage = ({ data: m }) => {
  const reply = (r) => postMessage({ id: m.id, ...r });
  try {
    if (m.type === 'trial') {
      const decide = m.code === null ? adapter.starterBot : compile(m.code);
      reply({ report: trial(adapter, decide, m.profile, m) });
    } else if (m.type === 'advise') reply({ advice: advise(adapter, compile(m.code), m.profile, m.found) });
    else if (m.type === 'load') { live = { decide: compile(m.code), memory: {} }; reply({ ready: true }); }
    else if (m.type === 'decide') reply({ move: live.decide(m.view, live.memory) });
  } catch (e) {
    const error = String(e?.message ?? e).slice(0, 200);
    reply(m.type === 'trial' ? { report: { fights: m.fights, winRate: 0, margin: -100, error, text: `It failed to run. Error: ${error}` } } : { error });
  }
};
