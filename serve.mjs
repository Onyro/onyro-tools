// serve.mjs: a small static server for this computer only. node serve.mjs [folder = web] [port = 4990]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), process.argv[2] ?? 'web'), PORT = Number(process.argv[3] ?? 4990);
const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8' };
http.createServer((q, r) => {
  let p; try { p = decodeURIComponent(new URL(q.url, 'http://x').pathname); } catch { r.writeHead(400).end(); return; }
  let f = path.join(ROOT, p.endsWith('/') ? p + 'index.html' : p); if (f !== ROOT && !f.startsWith(ROOT + path.sep)) { r.writeHead(403).end(); return; } if (!path.extname(f) && fs.existsSync(f + '.html')) f += '.html';
  fs.stat(f, (e, s) => { if (e || !s.isFile()) { r.writeHead(404, { 'content-type': 'text/plain' }).end('Not found'); return; } r.writeHead(200, { 'content-type': TYPE[path.extname(f)] ?? 'application/octet-stream', 'content-length': s.size, 'cache-control': 'no-cache' }); q.method === 'HEAD' ? r.end() : fs.createReadStream(f).pipe(r); });
}).listen(PORT, '127.0.0.1', () => console.log(`Onyro Tools: http://localhost:${PORT}`));
