// @vitest-environment node
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { afterEach, expect, test, vi } from 'vitest';
import { dossierJetable, garderSeul } from '../scripts/ci/jetable.mjs';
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
// STUDIO_BATTERIE : sur un Mac débranché, ces suites attendraient le secteur (test/batterie.test.js le vérifie).
function lancer(port, code, env = {}) {
  const { CI: _ci, STUDIO_TOUR: _tour, ...reste } = process.env;
  const p = spawn('node', ['scripts/ci/tour.mjs', 'node', '-e', code], {
    env: { ...reste, STUDIO_BATTERIE: '1', STUDIO_TOUR_PORT: String(port), ...env },
  });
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

// Sans rang, la dernière arrivée pouvait passer devant une suite qui attend depuis une heure.
test('les suites passent dans leur ordre d’arrivée, même quand celle qui tourne s’arrête d’un coup', async () => {
  const port = await portLibre();
  const premiere = lancer(port, 'console.log("en cours"); setTimeout(() => {}, 60000)');
  await contient(premiere, 'en cours');
  const ordre = [];
  const attentes = [];
  for (const nom of ['a', 'b', 'c']) {
    const dire = vi.fn();
    attentes.push(
      prendreTour({ port, suite: suite(`/${nom}`, nom.charCodeAt(0)), dire }).then(async (liberer) => {
        ordre.push(nom);
        await new Promise((ok) => setTimeout(ok, 20));
        liberer();
      }),
    );
    await vi.waitFor(() => expect(dire).toHaveBeenCalled());
  }
  // Laisser à la suite en cours le temps de donner son rang à la dernière arrivée.
  await new Promise((ok) => setTimeout(ok, 100));
  premiere.p.kill('SIGTERM');
  await Promise.all(attentes);
  expect(ordre).toEqual(['a', 'b', 'c']);
}, 15_000);

// La commande lance un petit-fils, comme ci:mac lance ses tests. Lui seul écrit, à intervalle régulier.
const travail = (fichier, duree) => {
  const petit = `const t = setInterval(() => require('fs').appendFileSync(${JSON.stringify(fichier)}, 'x'), 20); setTimeout(() => clearInterval(t), ${duree})`;
  return `console.log('en cours'); require('child_process').execFileSync('node', ['-e', ${JSON.stringify(petit)}])`;
};
const relire = (fichier) => `console.log('à moi', require('fs').readFileSync(${JSON.stringify(fichier)}, 'utf8').length); process.exit(3)`;
function fichierTemporaire() {
  const dir = mkdtempSync(join(tmpdir(), 'tour-'));
  fermer.push(() => rmSync(dir, { recursive: true, force: true }));
  return join(dir, 'travail');
}
const taille = (fichier) => readFileSync(fichier, 'utf8').length;

test.skipIf(process.platform === 'win32')(
  'arrêter une suite arrête aussi ses tests avant de laisser la place',
  async () => {
    const port = await portLibre();
    const fichier = fichierTemporaire();
    const premiere = lancer(port, travail(fichier, 60_000));
    await vi.waitFor(() => expect(taille(fichier)).toBeGreaterThan(2), 8000);
    const seconde = lancer(port, relire(fichier));
    await contient(seconde, 'J’attends mon tour');
    premiere.p.kill('SIGTERM');
    expect((await premiere.fin)[0]).toBe(143);
    // Le code de sortie de la suite reste celui que voit l'agent.
    expect((await seconde.fin)[0]).toBe(3);
    const vu = Number(/à moi (\d+)/.exec(seconde.lire())[1]);
    await new Promise((ok) => setTimeout(ok, 200));
    expect(taille(fichier)).toBe(vu);
  },
  15_000,
);

test.skipIf(process.platform === 'win32')(
  'une suite dont le lanceur est tué net est attendue jusqu’au bout, sans verrou à effacer',
  async () => {
    const port = await portLibre();
    const fichier = fichierTemporaire();
    const premiere = lancer(port, travail(fichier, 2500));
    await vi.waitFor(() => expect(taille(fichier)).toBeGreaterThan(2), 8000);
    premiere.p.kill('SIGKILL');
    const seconde = lancer(port, relire(fichier));
    await contient(seconde, 'tourne encore');
    expect((await seconde.fin)[0]).toBe(3);
    const vu = Number(/à moi (\d+)/.exec(seconde.lire())[1]);
    await new Promise((ok) => setTimeout(ok, 200));
    expect(taille(fichier)).toBe(vu);
  },
  15_000,
);

// Chaque suite tuée laissait jusqu’à 3 Go, 20 Go en deux jours.
test('la copie d’une suite tuée est retirée par la suivante, jamais celle d’une suite en cours', async () => {
  const racine = fichierTemporaire();
  mkdirSync(racine);
  const mort = spawn('node', ['-e', '']);
  await once(mort, 'close');
  const [abandonnee, active, autre] = [
    `studio-release-${mort.pid}-AbC123`,
    `studio-release-${process.ppid}-AbC123`,
    `studio-maj-${mort.pid}-AbC123`,
  ];
  for (const nom of [abandonnee, active, autre, 'studio-release-AbC123']) mkdirSync(join(racine, nom));
  const nouvelle = dossierJetable('studio-release', racine);
  expect(readdirSync(racine).sort()).toEqual([active, autre, 'studio-release-AbC123', basename(nouvelle)].sort());
});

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

test('la dernière qualification remplace les paquets des commits précédents, qui remplissaient le disque', () => {
  const dossier = mkdtempSync(join(tmpdir(), 'paquets-'));
  try {
    for (const sha of ['ancien', 'plus-ancien', 'dernier']) {
      mkdirSync(join(dossier, sha));
      writeFileSync(join(dossier, sha, 'ClipClap.dmg'), sha);
    }
    garderSeul(dossier, 'dernier');
    expect(readdirSync(dossier)).toEqual(['dernier']);
    expect(readdirSync(join(dossier, 'dernier'))).toEqual(['ClipClap.dmg']);
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
});
