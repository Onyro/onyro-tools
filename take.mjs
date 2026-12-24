// take.mjs: copy one tool's code out of this repository, with only the files it needs.
//   node take.mjs                         the tools and their modules
//   node take.mjs tideglass ../my-scene/onyro      copies that tool's module and everything it imports
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const W = path.join(path.dirname(fileURLToPath(import.meta.url)), 'web'), tools = JSON.parse(fs.readFileSync(path.join(W, 'tools.json'), 'utf8')), [id, to] = process.argv.slice(2), t = tools.find((x) => x.id === id);
if (!t || !to) { console.log(tools.map((x) => `${x.id.padEnd(24)}${x.name.padEnd(26)}${x.module ?? ''}`).join('\n')); console.log('\nnode take.mjs <tool> <folder>'); process.exit(id && !t ? 1 : 0); }
const seen = new Set(), dest = path.resolve(to);
(function take(f) { if (seen.has(f) || !fs.existsSync(path.join(W, f))) return; seen.add(f); let s = fs.readFileSync(path.join(W, f), 'utf8'); const dir = path.posix.dirname(f), code = s.replace(/^\s*\/\/.*$/gm, '');
  for (const m of code.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*|new URL\(\s*)(['"])((?:\.{1,2}\/|\/)[^'"]+\.js)\1/g)) take(m[2].startsWith('/') ? m[2].slice(1) : path.posix.join(dir, m[2]));
  s = s.replace(/((?:\bfrom\s*|\bimport\s*\(?\s*)['"])\/([^'"]+\.js)(?=['"])/g, (m, a, u) => { const r = path.posix.relative(dir, u); return a + (r.startsWith('.') ? r : './' + r); });
  const o = path.join(dest, f); fs.mkdirSync(path.dirname(o), { recursive: true }); fs.writeFileSync(o, s); })(t.module.slice(1));
fs.copyFileSync(path.join(W, '..', 'LICENSE'), path.join(dest, 'LICENSE')); fs.copyFileSync(path.join(W, '..', 'CREDITS.md'), path.join(dest, 'CREDITS.md'));
console.log(`${t.name}: ${seen.size} files in ${dest}\nStart from ${t.module.slice(1)}`);
