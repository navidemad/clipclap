/* bun run preview : construit le studio puis sert ses pages avec un faux pont Studio (stub.js)
   et des données de démonstration (demo.js), pour voir et capturer l'interface hors de Chrome.
   Port : le premier libre à partir de 4173, ou PORT. L'adresse à ouvrir est affichée au démarrage.
   Sans reconstruire : bun run preview --no-build */
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { tailleEcran } from './ecran.mjs';
import { surPortLibre } from './port.ts';

const root = join(import.meta.dir, '..', '..');
let out = '';

if (!process.argv.includes('--no-build')) {
  const b = Bun.spawnSync(['bun', 'run', 'build'], { cwd: root, stdout: 'inherit', stderr: 'inherit' });
  if (b.exitCode !== 0) process.exit(b.exitCode ?? 1);
}
const built = join(root, '.output', 'studio');
if (!existsSync(built)) throw new Error('Pas de build : lance bun run build');
const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.md': 'text/markdown; charset=utf-8',
};
const ouvrir = (port: number) =>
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
// Réserver le port avant d'écrire : chaque aperçu garde ses fichiers, même à deux dans le même dossier.
const port = surPortLibre(ouvrir, process.env.PORT).port;
out = join(root, '.output', 'preview', String(port));
rmSync(out, { recursive: true, force: true });
cpSync(built, out, { recursive: true });
cpSync(join(import.meta.dir, 'stub.js'), join(out, '__preview', 'stub.js'));
cpSync(join(import.meta.dir, 'demo.js'), join(out, '__preview', 'demo.js'));
cpSync(join(root, 'test', 'fixtures'), join(out, 'test', 'fixtures'), { recursive: true });

// Le faux pont Studio doit exister avant les modules de la page
const inject = '<script src="/__preview/stub.js"></script><script src="/__preview/demo.js"></script>';
const pages = readdirSync(out).filter((f) => f.endsWith('.html'));
for (const f of pages) {
  const p = join(out, f);
  const html = readFileSync(p, 'utf8');
  const i = html.indexOf('<script');
  writeFileSync(p, i < 0 ? html.replace('</head>', `${inject}</head>`) : html.slice(0, i) + inject + html.slice(i));
}

console.log(`Aperçu : ${pages.map((f) => `http://127.0.0.1:${port}/${f}`).join('  ')}`);
const { width, height } = tailleEcran();
console.log(`Fenêtre à utiliser : ${width} × ${height}, l’app agrandie sur cet écran.`);
console.log('Données de démo : window.studioDemo.seedProduction() dans la console de la page.');
