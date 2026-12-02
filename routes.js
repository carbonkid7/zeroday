// The two model-backed routes, shared by server.js and the Vercel functions.
import * as adapter from './public/adapters/fighter.js';
import { cleanProfile } from './public/scout.js';
import { createBot } from './creator.js';
import { writeWords } from './words.js';

export async function runRoute(name, b) {
  const profile = cleanProfile(b?.profile, adapter);
  if (name === 'words') return writeWords({ adapter, profile });
  const previous = b.previous && { code: String(b.previous.code).slice(0, 7000), report: { fights: Number(b.previous.report?.fights) || 0, text: String(b.previous.report?.text).slice(0, 2500) } };
  const timeout = Math.min(25_000, Math.max(1000, Number(b.timeout) || 25_000));
  return createBot({ adapter, profile, angle: Number(b.angle) || 0, previous, options: { timeout } });
}

// Limits are kept in memory. On Vercel that means per running instance, so a
// spending limit on the API key is still needed.
const PER_ADDRESS = 400, PER_DAY = Number(process.env.DAILY_CALLS) || 3000, WINDOW = 10 * 60_000;
let calls = new Map(), since = Date.now(), today = '', used = 0;
export function allowed(who) {
  const day = new Date().toISOString().slice(0, 10);
  if (day !== today) { today = day; used = 0; }
  if (Date.now() - since > WINDOW) { calls = new Map(); since = Date.now(); }
  const n = (calls.get(who) ?? 0) + 1; calls.set(who, n);
  return n <= PER_ADDRESS && ++used <= PER_DAY;
}

export const vercel = (name) => async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'not allowed' });
  if (!String(req.headers['content-type']).startsWith('application/json')) return res.status(415).json({ error: 'json only' });
  if (!allowed(String(req.headers['x-forwarded-for']).split(',')[0])) return res.status(429).json({ error: 'Too many requests right now.' });
  try { res.status(200).json(await runRoute(name, req.body)); }
  catch (e) { console.error(name, e.message); res.status(502).json({ error: e.message }); }
};
