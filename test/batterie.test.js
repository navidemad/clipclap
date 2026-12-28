// @vitest-environment node
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { attendreSecteur, batterie } from '../scripts/ci/batterie.mjs';
import { prendreTour } from '../scripts/ci/tour.mjs';
import { commande } from '../scripts/ci/vitest.mjs';

const etat = (source, charge) =>
  `Now drawing from '${source}'\n -InternalBattery-0 (id=23003235)\t${charge}%; discharging; 1:12 remaining present: true\n`;

// Une suite retenue à tort ne partirait jamais : tout ce qui n’est pas clairement une batterie de Mac laisse passer.
test('seul un Mac qui tourne sur sa batterie est retenu', () => {
  const lire = (texte) => batterie({ plateforme: 'darwin', lire: () => texte });
  expect(lire(etat('Battery Power', 36))).toEqual({ charge: '36' });
  expect(lire(etat('AC Power', 36))).toBeNull();
  expect(lire("Now drawing from 'AC Power'\n")).toBeNull();
  const pmset = vi.fn(() => etat('Battery Power', 36));
  expect(batterie({ plateforme: 'win32', lire: pmset })).toBeNull();
  expect(pmset).not.toHaveBeenCalled();
  const absent = () => {
    throw new Error('ENOENT');
  };
  expect(batterie({ plateforme: 'darwin', lire: absent })).toBeNull();
});

test('la suite attend d’être branchée et dit comment passer outre', async () => {
  const lire = vi.fn().mockReturnValueOnce({ charge: '36' }).mockReturnValueOnce({ charge: '35' }).mockReturnValue(null);
  const dire = vi.fn();
  await attendreSecteur({ lire, dire, rythme: 1 });
  expect(lire).toHaveBeenCalledTimes(3);
  expect(dire.mock.calls[0][0]).toMatch(/sur batterie \(36 %\)[\s\S]*STUDIO_BATTERIE=1/);
  dire.mockClear();
  await attendreSecteur({ lire: () => null, dire });
  expect(dire).not.toHaveBeenCalled();
});

describe('Vitest', () => {
  test('sur secteur, rien ne change', () => {
    expect(commande(['test/parse.test.js'], null).slice(1)).toEqual(['node_modules/vitest/vitest.mjs', 'run', 'test/parse.test.js']);
  });

  // Plus lents par choix, les tests dépasseraient leur délai de 5 s sans défaut dans le code.
  test('sur batterie, la priorité baisse et le délai s’allonge, sauf s’il est demandé', () => {
    const args = commande(['test/parse.test.js'], { charge: '36' });
    expect(args.slice(0, 3)).toEqual(['taskpolicy', '-c', 'utility']);
    expect(args.slice(-2)).toEqual(['test/parse.test.js', '--testTimeout=15000']);
    expect(commande(['--testTimeout=60000'], { charge: '36' }).filter((a) => a.startsWith('--testTimeout'))).toEqual([
      '--testTimeout=60000',
    ]);
  });
});

// Le vrai script, avec un faux `pmset` qui lit la source de courant dans un fichier.
describe.skipIf(process.platform !== 'darwin')('la file des suites sur un Mac', () => {
  const fermer = [];
  afterEach(() => {
    for (const f of fermer.splice(0)) f();
  });

  function machine(source) {
    const dossier = mkdtempSync(join(tmpdir(), 'pmset-'));
    fermer.push(() => rmSync(dossier, { recursive: true, force: true }));
    const courant = (nouvelle) => writeFileSync(join(dossier, 'etat'), etat(nouvelle, 36));
    courant(source);
    writeFileSync(join(dossier, 'pmset'), `#!/bin/sh\ncat '${join(dossier, 'etat')}'\n`);
    chmodSync(join(dossier, 'pmset'), 0o755);
    const lancer = (port, env = {}) => {
      const { CI: _ci, STUDIO_TOUR: _tour, STUDIO_BATTERIE: _batterie, ...reste } = process.env;
      const p = spawn('node', ['scripts/ci/tour.mjs', 'node', '-e', 'console.log("partie")'], {
        env: { ...reste, PATH: `${dossier}${delimiter}${process.env.PATH}`, STUDIO_TOUR_PORT: String(port), ...env },
      });
      let sortie = '';
      for (const flux of [p.stdout, p.stderr]) flux.on('data', (d) => (sortie += d));
      fermer.push(() => p.kill('SIGKILL'));
      return { fin: once(p, 'close'), contient: (texte) => vi.waitFor(() => expect(sortie).toContain(texte), 8000), lire: () => sortie };
    };
    return { courant, lancer };
  }
  async function portLibre() {
    const s = createServer().listen(0, '127.0.0.1');
    await once(s, 'listening');
    const { port } = s.address();
    await new Promise((ok) => s.close(ok));
    return port;
  }

  // Une suite qui attend le secteur en gardant la place bloquerait celle que l’utilisateur force.
  test('sur batterie, la suite attend sans tenir la place, et STUDIO_BATTERIE la lance', async () => {
    const port = await portLibre();
    const { lancer } = machine('Battery Power');
    const retenue = lancer(port);
    await retenue.contient('sur batterie (36 %)');
    const forcee = lancer(port, { STUDIO_BATTERIE: '1' });
    expect((await forcee.fin)[0]).toBe(0);
    expect(forcee.lire()).toBe('partie\n');
    expect(retenue.lire()).not.toContain('partie');
  }, 15_000);

  test('un Mac débranché pendant l’attente du tour retient la suite', async () => {
    const port = await portLibre();
    const { courant, lancer } = machine('AC Power');
    const liberer = await prendreTour({ port, suite: { commande: 'bun run ci', dossier: '/w', pid: 1, depuis: Date.now() } });
    fermer.push(liberer);
    const suivante = lancer(port);
    await suivante.contient('J’attends mon tour');
    courant('Battery Power');
    liberer();
    await suivante.contient('sur batterie (36 %)');
    expect(suivante.lire()).not.toContain('partie');
  }, 15_000);
});
