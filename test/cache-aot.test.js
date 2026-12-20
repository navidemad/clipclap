// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { compilerLiaison } from '../desktop/cache-aot.ts';

function atelier({ onTestFinished }) {
  const dir = mkdtempSync(join(tmpdir(), 'studio aot-'));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  const acp = join(dir, 'acp');
  const binaire = join(dir, 'liaison', process.platform === 'win32' ? 'liaison.exe' : 'liaison');
  mkdirSync(acp);
  mkdirSync(join(dir, 'liaison'));
  const ecrire = (nom, texte) => writeFileSync(join(acp, nom), texte);
  ecrire('package.json', '{}');
  ecrire('bun.lock', 'v1');
  ecrire('entree.mjs', "await import('../radar.ts');");
  ecrire('../radar.ts', "console.log('un')");
  return { acp, binaire, ecrire };
}

test('une retouche du Studio conserve le binaire mais un import dynamique partagé avec le Radar le renouvelle', (t) => {
  const { acp, binaire, ecrire } = atelier(t);
  const appels = [];
  const construire = () =>
    compilerLiaison(
      acp,
      binaire,
      (args) => {
        appels.push(args[0]);
        if (args[0] === 'compile') execFileSync('bun', args, { cwd: acp, stdio: 'pipe' });
      },
      'bun-dev',
    );
  construire();
  ecrire('../Studio.svelte', '<p>Bienvenue</p>');
  construire();
  expect(appels).toEqual(['install', 'compile']);
  ecrire('../radar.ts', "console.log('deux')");
  construire();
  expect(execFileSync(binaire, [], { encoding: 'utf8' }).trim()).toBe('deux');
}, 15000);

test('un verrou ou un compilateur différent, un exécutable altéré et un paquet imposent chacun une reconstruction', (t) => {
  const { acp, binaire, ecrire } = atelier(t);
  const appels = [];
  const construire = (revision) =>
    compilerLiaison(
      acp,
      binaire,
      (args) => {
        appels.push(args[0]);
        if (args[0] !== 'compile') return;
        writeFileSync(binaire, 'intact', { mode: 0o755 });
        if (revision) writeFileSync(args.at(-1).slice('--metafile='.length), JSON.stringify({ inputs: { 'entree.mjs': {} } }));
      },
      revision,
    );
  construire('1');
  construire('1');
  expect(appels.splice(0)).toEqual(['install', 'compile']);
  ecrire('bun.lock', 'v2');
  construire('1');
  expect(appels.splice(0)).toEqual(['install', 'compile']);
  construire('2');
  expect(appels.splice(0)).toEqual(['install', 'compile']);
  writeFileSync(binaire, 'modifié');
  construire('2');
  expect(appels.splice(0)).toEqual(['install', 'compile']);
  construire();
  expect(appels).toEqual(['install', 'compile']);
});
