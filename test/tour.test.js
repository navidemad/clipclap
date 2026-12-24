import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { afterEach, expect, test, vi } from 'vitest';
import { prendreTour } from '../scripts/ci/tour.mjs';

const fermer = [];
afterEach(() => {
  for (const f of fermer.splice(0)) f();
});

async function portLibre() {
  const s = createServer().listen(0, '127.0.0.1');
  await once(s, 'listening');
  const { port } = s.address();
  await new Promise((ok) => s.close(ok));
  return port;
}
const suite = (dossier, pid) => ({ commande: 'bun run ci', dossier, pid, depuis: Date.now() });

// Lance le vrai script. La suite qui exécute ces tests tient elle-même le tour : ne pas en hériter.
function lancer(port, code, env = {}) {
  const { CI: _ci, STUDIO_TOUR: _tour, ...reste } = process.env;
  const p = spawn('node', ['scripts/ci/tour.mjs', 'node', '-e', code], { env: { ...reste, STUDIO_TOUR_PORT: String(port), ...env } });
  let sortie = '';
  for (const flux of [p.stdout, p.stderr]) flux.on('data', (d) => (sortie += d));
  fermer.push(() => p.kill('SIGKILL'));
  return { p, fin: once(p, 'close'), lire: () => sortie };
}
const contient = (s, texte) => vi.waitFor(() => expect(s.lire()).toContain(texte), 8000);

// Plusieurs suites ensemble font dépasser les délais des essais Electron sans défaut dans le code.
test('la deuxième suite dit qui elle attend et ne part qu’à la fin de la première', async () => {
  const port = await portLibre();
  const premiere = await prendreTour({ port, suite: suite('/worktrees/visuels', 41) });
  const dire = vi.fn();
  let partie = false;
  const attente = prendreTour({ port, suite: suite('/worktrees/montage', 42), dire }).then((liberer) => {
    partie = true;
    return liberer;
  });
  await vi.waitFor(() => expect(dire).toHaveBeenCalledTimes(1));
  expect(dire.mock.calls[0][0]).toMatch(/depuis \d\d:\d\d : bun run ci\n {2}dans \/worktrees\/visuels \(processus 41\)/);
  expect(partie).toBe(false);
  premiere();
  fermer.push(await attente);
});

test('trois suites en attente passent une par une', async () => {
  const port = await portLibre();
  let actives = 0;
  let maximum = 0;
  await Promise.all(
    [1, 2, 3, 4].map(async (pid) => {
      const liberer = await prendreTour({ port, suite: suite('/w', pid), dire: () => {} });
      maximum = Math.max(maximum, ++actives);
      await new Promise((ok) => setTimeout(ok, 20));
      actives--;
      liberer();
    }),
  );
  expect(maximum).toBe(1);
});

test('un port pris par un autre programme ne bloque pas la suite', async () => {
  const etranger = createServer((s) => s.write('HTTP/1.1 400\n')).listen(0, '127.0.0.1');
  await once(etranger, 'listening');
  fermer.push(() => etranger.close());
  const dire = vi.fn();
  await prendreTour({ port: etranger.address().port, suite: suite('/w', 1), dire });
  expect(dire).toHaveBeenCalledWith(expect.stringContaining('autre programme'));
});

test('une suite tuée brutalement rend son tour sans nettoyage à la main', async () => {
  const port = await portLibre();
  const premiere = lancer(port, 'console.log("en cours"); setTimeout(() => {}, 1500)');
  await contient(premiere, 'en cours');
  const seconde = lancer(port, 'console.log("à moi"); process.exit(3)');
  await contient(seconde, 'J’attends mon tour');
  expect(seconde.lire()).not.toContain('à moi');
  premiere.p.kill('SIGKILL');
  // Le code de sortie de la suite reste celui que voit l'agent.
  expect((await seconde.fin)[0]).toBe(3);
  expect(seconde.lire()).toContain('à moi');
}, 15_000);

test('la suite lancée par ci:mac dans sa copie n’attend pas ci:mac, et GitHub n’attend jamais', async () => {
  const port = await portLibre();
  fermer.push(await prendreTour({ port, suite: suite('/w', 1) }));
  const imbriquee = `require('child_process').execFileSync('node', ['scripts/ci/tour.mjs', 'node', '-e', 'console.log("imbriquée")'], { stdio: 'inherit' })`;
  const autre = await portLibre();
  const mac = lancer(autre, imbriquee);
  expect((await mac.fin)[0]).toBe(0);
  expect(mac.lire()).toContain('imbriquée');
  const github = lancer(port, 'console.log("direct")', { CI: 'true' });
  expect((await github.fin)[0]).toBe(0);
  expect(github.lire()).toBe('direct\n');
}, 15_000);
