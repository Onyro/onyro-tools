// build.mjs: web/ -> dist/, the same addresses in far fewer, smaller files. Run: npm install, npm run build
import { build, transform } from 'esbuild'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.dirname(fileURLToPath(import.meta.url)), W = path.join(ROOT, 'web'), D = path.join(ROOT, 'dist'), t0 = Date.now();
fs.rmSync(D, { recursive: true, force: true });
const files = fs.readdirSync(W, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.relative(W, path.join(e.parentPath, e.name)).replace(/\\/g, '/'));
const code = files.filter((f) => f.endsWith('.js') && !f.startsWith('vendor/')), workers = code.filter((f) => /worker\.js$/.test(f) && f !== 'grow-worker.js');
const rooted = (a) => { const dir = '/' + path.relative(W, path.dirname(a.path)).replace(/\\/g, '/'); return { loader: 'js', contents: fs.readFileSync(a.path, 'utf8').replace(/new URL\('(\.[^']+worker\.js)', import\.meta\.url\)/g, (m, f) => `new URL('${path.posix.join(dir, f)}', import.meta.url)`) }; };
await build({
  entryPoints: ['home.js', 'hero.js', 'play.js', 'site.js', 'my-saves.js', 'library-ui.js', 'library-play.js', ...workers].map((f) => path.join(W, f)), outbase: W, outdir: D, chunkNames: 'c/[hash]',
  bundle: true, splitting: true, format: 'esm', minify: true, target: 'es2022', legalComments: 'none', logLevel: 'warning', logOverride: { 'empty-import-meta': 'silent' },
  plugins: [{ name: 'site', setup(b) {
    b.onResolve({ filter: /^three(\/|$)/ }, (a) => ({ path: a.path, external: true }));
    b.onResolve({ filter: /^\// }, (a) => (a.kind === 'entry-point' ? undefined : { path: path.join(W, a.path) }));
    /* a worker's address is written from its own file: once bundled, from the site's root */
    b.onLoad({ filter: /\.js$/ }, rooted);
  } }],
});
/* the front page's worker has no import map, and the page a visitor downloads (piece.js) must stand alone: three is built into both */
for (const f of ['grow-worker.js', 'piece.js']) await build({ entryPoints: [path.join(W, f)], outfile: path.join(D, f), bundle: true, format: 'esm', minify: true, target: 'es2022', legalComments: 'none', logLevel: 'warning', logOverride: { 'empty-import-meta': 'silent' }, banner: { js: '/* holds three.js, MIT licence: /vendor/three/LICENSE */' },
  plugins: [{ name: 'worker', setup(b) { const V = path.join(W, 'vendor/three/build/'); b.onResolve({ filter: /^three(\/webgpu)?$/ }, () => ({ path: V + 'three.webgpu.js' })); b.onResolve({ filter: /^three\/tsl$/ }, () => ({ path: V + 'three.tsl.js' })); b.onLoad({ filter: /worker\.js$|client\.js$/ }, rooted); b.onResolve({ filter: /^three\/addons\// }, (a) => ({ path: path.join(W, 'vendor/three/examples/jsm', a.path.slice(13)) })); b.onResolve({ filter: /^\// }, (a) => (a.kind === 'entry-point' ? undefined : { path: path.join(W, a.path) })); } }] });
if (/<!--|<\/?script/i.test(fs.readFileSync(path.join(D, 'piece.js'), 'utf8'))) throw new Error('piece.js cannot stand inside a page: it holds a script tag or a comment mark');
await Promise.all(files.filter((f) => !code.includes(f)).map(async (f) => {
  const to = path.join(D, f); fs.mkdirSync(path.dirname(to), { recursive: true });
  if (f.startsWith('vendor/') && !f.startsWith('vendor/gsap/') && f.endsWith('.js')) { const src = fs.readFileSync(path.join(W, f), 'utf8'), own = src.match(/^(?:\/\/.*\r?\n)+/)?.[0] ?? '';   /* a library that is not three.js's own keeps its notice */
    fs.writeFileSync(to, (/copyright/i.test(own) ? own : '/* three.js, MIT licence: /vendor/three/LICENSE */\n') + (await transform(src, { minify: true, format: 'esm', legalComments: 'none' })).code); }
  else fs.copyFileSync(path.join(W, f), to);
}));
for (const f of ['LICENSE', 'CREDITS.md']) if (fs.existsSync(path.join(ROOT, f))) fs.copyFileSync(path.join(ROOT, f), path.join(D, f));
const out = fs.readdirSync(D, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()); console.log(`dist/: ${out.length} files, ${(out.reduce((s, e) => s + fs.statSync(path.join(e.parentPath, e.name)).size, 0) / 1e6).toFixed(0)} MB, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
