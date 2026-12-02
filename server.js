// Local server. Serves the page on 127.0.0.1 only. Model calls will live here
// too, so the API key never reaches the browser.
import http from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, 'public');
const PORT = Number(process.env.PORT) || 4000;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const HEADERS = {
  'Content-Security-Policy': "default-src 'self'; connect-src 'self'; img-src 'self' data:; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store',
};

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
    if (req.method !== 'GET') return send(405, 'text/plain', 'not allowed');
    const file = path.join(PUBLIC, url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname));
    if (!file.startsWith(PUBLIC + path.sep)) return send(403, 'text/plain', 'no');
    send(200, TYPES[path.extname(file)] ?? 'application/octet-stream', await readFile(file));
  } catch (e) {
    send(e.code === 'ENOENT' || e.code === 'EISDIR' ? 404 : 400, 'text/plain', 'not found');
  }
}).listen(PORT, '127.0.0.1', () => console.log(`DayZero: http://127.0.0.1:${PORT}`));
