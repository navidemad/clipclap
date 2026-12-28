// @vitest-environment node
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, expect, test } from 'vitest';
import { bilan, echecs } from '../scripts/ci/journal.mjs';

const dossiers = [];
afterEach(() => {
  for (const d of dossiers.splice(0)) rmSync(d, { recursive: true, force: true });
});

// Extrait d’une vraie suite du 28 décembre 2026 : le nom utile était à la ligne 632 sur 799, puis répété dans le résumé de node:test.
const rate = `$ node --test test/electron/liaison.mjs
✔ un envoi refusé garde le brouillon (120.5ms)
✖ récupération automatique sans nouvel envoi au démarrage (2690.915917ms)
ℹ tests 33
ℹ pass 29
ℹ fail 1
ℹ skipped 3
✖ failing tests:

test at test/electron/liaison.mjs:12:1
✖ récupération automatique sans nouvel envoi au démarrage (2690.915917ms)
  Error: Démarrage du profil liaison impossible (, )
error: script "test:electron" exited with code 1
AggregateError: Échec des parcours Electron
Node.js v26.15.1
error: script "ci" exited with code 1
`;

test('le bilan nomme chaque test en échec une seule fois, sans qu’il faille fouiller le journal', () => {
  expect(echecs(rate)).toEqual(['récupération automatique sans nouvel envoi au démarrage']);
  expect(echecs(' FAIL  |purs| test/design.test.js > un écran assemble des blocs > aucun composant ne dépasse 260 lignes\n')).toEqual([
    '|purs| test/design.test.js > un écran assemble des blocs > aucun composant ne dépasse 260 lignes',
  ]);
  expect(bilan(rate, 1, 'ci.log')).toMatch(/^✕ Suite en échec, code 1\. Un test en cause :\n {2}✖ récupération/);
});

test('une suite arrêtée sans test en cause montre la fin de l’étape, sans la pile d’appels', () => {
  const types = `$ biome check .\nChecked 400 files\n$ svelte-check\nsrc/App.svelte:12:3\nError: Type 'string' is not assignable\n    at main (local.mjs:86:3)\nerror: script "check" exited with code 1\n`;
  const lu = bilan(types, 1, 'ci.log');
  expect(lu).toContain("Error: Type 'string' is not assignable");
  expect(lu).not.toContain('Checked 400 files');
  expect(lu).not.toContain('at main');
});

// Un texte rassurant ne vaut pas une réussite : seul le code de sortie compte.
test('un code d’erreur donne un échec même quand tous les tests affichés ont réussi', () => {
  expect(bilan('      Tests  12 passed (12)\nℹ pass 30\nCI du Studio: 1:00.000 (m:ss.mmm)\n', 143, 'ci.log')).toMatch(
    /^✕ Suite en échec, code 143/,
  );
});

test('une réussite donne les comptes, les tests ignorés et la qualification qui reste à lancer', () => {
  const reussi = `$ vitest run\n      Tests  1694 passed (1694)\nℹ pass 30\nℹ skipped 3\nℹ pass 32\nℹ skipped 0\nCI du Studio: 3:09.494 (m:ss.mmm)\nCette branche touche l’app installée (bun.lock).\nCommite puis lance \`bun run ci:mac\`, qui inclut cette suite.\n`;
  const lu = bilan(reussi, 0, 'ci.log', '3 min 09 s');
  expect(lu).toMatch(/^✓ Suite réussie en 3 min 09 s : 1\s694 tests unitaires, 62 scénarios, 3 ignorés\./);
  expect(lu).toContain('Commite puis lance `bun run ci:mac`');
});

function lancer(code, env = {}) {
  const dossier = mkdtempSync(join(tmpdir(), 'journal-'));
  dossiers.push(dossier);
  const { CI: _ci, STUDIO_TOUR: _tour, ...reste } = process.env;
  // Un port à soi : la suite qui exécute ce test tient déjà le tour de la machine.
  const port = String(30_000 + Math.floor(Math.random() * 20_000));
  const r = spawnSync('node', [resolve('scripts/ci/tour.mjs'), '--journal', 'node', '-e', code], {
    cwd: dossier,
    encoding: 'utf8',
    env: { ...reste, STUDIO_BATTERIE: '1', STUDIO_TOUR_PORT: port, ...env },
  });
  const journaux = () => readdirSync(join(dossier, '.output/ci')).map((f) => readFileSync(join(dossier, '.output/ci', f), 'utf8'));
  return { ...r, journaux };
}

// Vécu trois fois : la suite échouait, la commande qui l’entourait rendait 0 et la session annonçait une réussite.
test('la commande rend le code de la suite, garde toute la sortie dans le journal et n’affiche que le bilan', () => {
  const r = lancer('console.log("$ vitest run\\nligne de détail"); console.error("✖ un test (3ms)"); process.exit(3)');
  expect(r.status).toBe(3);
  expect(r.stdout).toContain('$ vitest run');
  expect(r.stdout).toContain('✕ Suite en échec, code 3. Un test en cause :\n  ✖ un test');
  expect(r.stdout).not.toContain('ligne de détail');
  expect(r.journaux()).toEqual([expect.stringContaining('ligne de détail')]);
}, 15_000);

test('dans `ci:mac` et sur GitHub la suite écrit directement, sinon son échec manquerait au journal qui l’entoure', () => {
  for (const env of [{ STUDIO_TOUR: '1' }, { CI: 'true' }]) {
    const r = lancer('console.log("ligne de détail")', env);
    expect(r.stdout).toBe('ligne de détail\n');
    expect(r.journaux).toThrow();
  }
}, 15_000);
