/* bun run preview : construit l'extension puis sert ses pages avec un faux chrome.* (stub.js)
   et des données de démonstration (demo.js), pour voir et capturer l'interface hors de Chrome.
   Port : PORT=4173 par défaut. Sans reconstruire : bun run preview --no-build */
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const root = join(import.meta.dir, '..', '..');
const out = join(root, '.output', 'preview');
const port = Number(process.env.PORT || 4173);

if (!process.argv.includes('--no-build')) {
  const b = Bun.spawnSync(['bunx', 'wxt', 'build'], { cwd: root, stdout: 'inherit', stderr: 'inherit' });
  if (b.exitCode !== 0) process.exit(b.exitCode ?? 1);
}
const built = join(root, '.output', 'chrome-mv3');
if (!existsSync(built)) throw new Error('Pas de build : lance bun run build');
rmSync(out, { recursive: true, force: true });
cpSync(built, out, { recursive: true });
cpSync(join(import.meta.dir, 'stub.js'), join(out, '__preview', 'stub.js'));
cpSync(join(import.meta.dir, 'demo.js'), join(out, '__preview', 'demo.js'));
cpSync(join(root, 'test', 'fixtures'), join(out, '__preview', 'fixtures'), { recursive: true });

// Le faux chrome.* doit exister avant les modules de la page
const inject = '<script src="/__preview/stub.js"></script><script src="/__preview/demo.js"></script>';
const pages = readdirSync(out).filter((f) => f.endsWith('.html'));
for (const f of pages) {
  const p = join(out, f);
  const html = readFileSync(p, 'utf8');
  const i = html.indexOf('<script');
  writeFileSync(p, i < 0 ? html.replace('</head>', `${inject}</head>`) : html.slice(0, i) + inject + html.slice(i));
}

const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.md': 'text/markdown; charset=utf-8',
};
Bun.serve({
  hostname: '127.0.0.1',
  port,
  fetch(req) {
    const path = normalize(decodeURIComponent(new URL(req.url).pathname)).replace(/^(\.\.[/\\])+/, '');
    const file = Bun.file(join(out, path === '/' ? 'studio.html' : path));
    const type = types[extname(path)];
    return file
      .exists()
      .then((ok) =>
        ok ? new Response(file, type ? { headers: { 'content-type': type } } : undefined) : new Response('Introuvable', { status: 404 }),
      );
  },
});
console.log(`Aperçu : ${pages.map((f) => `http://127.0.0.1:${port}/${f}`).join('  ')}`);
console.log('Données de démo : window.studioDemo.seedProduction() dans la console de la page.');
