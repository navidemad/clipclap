// Comparaison ponctuelle réservée au contenu statique. Aucun projet ni service externe.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';

test('le Kit garde la même origine, sa CSP et les types requis par Whisper', () => {
  const profil = mkdtempSync(join(tmpdir(), 'sources-studio-'));
  try {
    const essai = join(profil, 'protocole.mjs');
    execFileSync('bun', ['build', 'test/electron/essai-sources.mjs', '--target=node', '--external=electron', '--outfile', essai]);
    const electron = createRequire(resolve('desktop/package.json'))('electron');
    execFileSync(electron, [...(process.platform === 'linux' ? ['--no-sandbox'] : []), '--user-data-dir=' + profil, essai], {
      timeout: 50000,
      stdio: 'inherit',
      env: { ...process.env, STUDIO_KIT: resolve('.output/studio'), STUDIO_RESULTAT: join(profil, 'rapport') },
    });
    const resultats = JSON.parse(readFileSync(join(profil, 'rapport'), 'utf8'));
    for (const [api, mesures] of Object.entries(resultats)) {
      const tri = mesures.map((m) => m.ms).sort((a, b) => a - b);
      console.log(JSON.stringify({ os: process.platform, api, mediane: tri[2], ms: tri, controle: mesures[0] }));
      assert.equal(tri.length, 5);
      for (const m of mesures) {
        assert.equal(m.origine, 'studio://app');
        assert.equal(m.securise, true);
        assert.equal(m.csp, true);
        assert.equal(m.wasm, 'application/wasm');
        assert.equal(m.kit, true);
        assert.ok([404, 'rejet'].includes(m.absent));
        assert.ok([404, 'rejet'].includes(m.hors));
      }
    }
  } finally {
    rmSync(profil, { recursive: true, force: true, maxRetries: 5 });
  }
});
