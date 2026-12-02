// Serves the page and makes the model calls, so the API key never reaches the
// browser. Listens on 127.0.0.1 unless HOST is set (for hosting).
import http from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as adapter from './public/adapters/fighter.js';
import { cleanProfile } from './public/scout.js';
import { createBot } from './creator.js';
import { writeWords } from './words.js';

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

// Stops strangers draining the API key once this is public. Judges may share
// one venue address, so the per-address limit is generous.
const LOCAL = !process.env.HOST;
const PER_ADDRESS = 400, PER_DAY = Number(process.env.DAILY_CALLS) || 3000, WINDOW = 10 * 60_000;
let calls = new Map(), today = '', used = 0;
setInterval(() => { calls = new Map(); }, WINDOW).unref();
function allowed(req) {
  const day = new Date().toISOString().slice(0, 10);
  if (day !== today) { today = day; used = 0; }
  const who = LOCAL ? 'local' : String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress).split(',')[0];
  const n = (calls.get(who) ?? 0) + 1; calls.set(who, n);
  return n <= PER_ADDRESS && ++used <= PER_DAY;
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
    if (LOCAL && req.method === 'POST' && url.pathname === '/api/test-log') {
      if (req.headers['content-type'] !== 'application/json') return send(415, 'text/plain', 'json only');
      const data = await body(req);
      await mkdir(path.join(ROOT, 'data'), { recursive: true });
      await writeFile(path.join(ROOT, 'data', `test-${Date.now()}.json`), JSON.stringify(data));
      return send(200, 'application/json', '{"saved":true}');
    }
    if (req.method === 'POST' && (url.pathname === '/api/bot' || url.pathname === '/api/words')) {
      const json = (code, data) => send(code, 'application/json', JSON.stringify(data));
      if (req.headers['content-type'] !== 'application/json') return json(415, { error: 'json only' });
      if (!allowed(req)) return json(429, { error: 'Too many requests right now.' });
      const b = await body(req, 300_000), profile = cleanProfile(b.profile, adapter);
      try {
        if (url.pathname === '/api/words') return json(200, await writeWords({ adapter, profile }));
        const previous = b.previous && { code: String(b.previous.code).slice(0, 7000), report: { fights: Number(b.previous.report?.fights) || 0, text: String(b.previous.report?.text).slice(0, 2500) } };
        const timeout = Math.min(25_000, Math.max(1000, Number(b.timeout) || 25_000));
        return json(200, await createBot({ adapter, profile, angle: Number(b.angle) || 0, previous, options: { timeout } }));
      } catch (e) { console.error(url.pathname, e.message); return json(502, { error: e.message }); }
    }
    if (req.method !== 'GET') return send(405, 'text/plain', 'not allowed');
    const file = path.join(PUBLIC, url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname));
    if (!file.startsWith(PUBLIC + path.sep)) return send(403, 'text/plain', 'no');
    if (file.endsWith('gym.worker.js')) { res.writeHead(200, { ...WORKER, 'Content-Type': 'text/javascript' }); return res.end(await readFile(file)); }
    send(200, TYPES[path.extname(file)] ?? 'application/octet-stream', await readFile(file));
  } catch (e) {
    send(e.code === 'ENOENT' || e.code === 'EISDIR' ? 404 : 400, 'text/plain', 'not found');
  }
}).listen(PORT, process.env.HOST || '127.0.0.1', () => console.log(`DayZero: http://127.0.0.1:${PORT}`));
