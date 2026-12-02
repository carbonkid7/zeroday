// Local server. Serves the page on 127.0.0.1 only. Model calls will live here
// too, so the API key never reaches the browser.
import http from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as adapter from './public/adapters/fighter.js';
import { createBot } from './creator.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, 'public');
const PORT = Number(process.env.PORT) || 4000;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const HEADERS = {
  'Content-Security-Policy': "default-src 'self'; connect-src 'self'; img-src 'self' data:; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store',
};

// AI-written bots run only in this worker: eval allowed, no network at all.
const WORKER = { ...HEADERS, 'Content-Security-Policy': "default-src 'none'; script-src 'self' 'unsafe-eval'; connect-src 'none'" };

// Rebuilds the profile from known keys and whole numbers only, so nothing a
// visitor types can reach the model through it.
const PART = /^[a-z]{0,12}(?:>[a-z]{1,12})?(?:\|[a-z]{1,12}){0,3}$/;
function cleanProfile(p) {
  const table = (t) => {
    const out = {};
    for (const [k, row] of Object.entries(t ?? {}).slice(0, 2000)) {
      if (!PART.test(k)) continue;
      for (const [m, n] of Object.entries(row)) if (adapter.moves.includes(m) && Number.isInteger(n) && n > 0 && n < 1e5) (out[k] ??= {})[m] = n;
    }
    return out;
  };
  const groups = table(p?.groups), decisions = Object.values(groups[''] ?? {}).reduce((a, b) => a + b, 0);
  if (!decisions) throw new Error('empty profile');
  return { decisions, groups, situations: table(p.situations) };
}

async function body(req, limit = 2_000_000) {
  let text = '';
  for await (const chunk of req) { text += chunk; if (text.length > limit) throw new Error('too large'); }
  return JSON.parse(text);
}

http.createServer(async (req, res) => {
  const send = (code, type, data) => { res.writeHead(code, { ...HEADERS, 'Content-Type': `${type}; charset=utf-8` }); res.end(data); };
  try {
    const url = new URL(req.url, 'http://localhost');
    // Keeps test rounds in data/ (git-ignored) so the predictor can be checked on real play.
    if (req.method === 'POST' && url.pathname === '/api/test-log') {
      if (req.headers['content-type'] !== 'application/json') return send(415, 'text/plain', 'json only');
      const data = await body(req);
      await mkdir(path.join(ROOT, 'data'), { recursive: true });
      await writeFile(path.join(ROOT, 'data', `test-${Date.now()}.json`), JSON.stringify(data));
      return send(200, 'application/json', '{"saved":true}');
    }
    if (req.method === 'POST' && url.pathname === '/api/bot') {
      if (req.headers['content-type'] !== 'application/json') return send(415, 'text/plain', 'json only');
      const b = await body(req, 300_000);
      const previous = b.previous && { code: String(b.previous.code).slice(0, 7000), report: { fights: Number(b.previous.report?.fights) || 0, text: String(b.previous.report?.text).slice(0, 2500) } };
      const timeout = Math.min(25_000, Math.max(1000, Number(b.timeout) || 25_000));
      const profile = cleanProfile(b.profile);
      try { return send(200, 'application/json', JSON.stringify(await createBot({ adapter, profile, angle: Number(b.angle) || 0, previous, options: { timeout } }))); }
      catch (e) { console.error('bot:', e.message); return send(502, 'application/json', JSON.stringify({ error: e.message })); }
    }
    if (req.method !== 'GET') return send(405, 'text/plain', 'not allowed');
    const file = path.join(PUBLIC, url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname));
    if (!file.startsWith(PUBLIC + path.sep)) return send(403, 'text/plain', 'no');
    if (file.endsWith('gym.worker.js')) { res.writeHead(200, { ...WORKER, 'Content-Type': 'text/javascript' }); return res.end(await readFile(file)); }
    send(200, TYPES[path.extname(file)] ?? 'application/octet-stream', await readFile(file));
  } catch (e) {
    send(e.code === 'ENOENT' || e.code === 'EISDIR' ? 404 : 400, 'text/plain', 'not found');
  }
}).listen(PORT, '127.0.0.1', () => console.log(`DayZero: http://127.0.0.1:${PORT}`));
