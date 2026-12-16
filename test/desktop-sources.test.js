// @vitest-environment node
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { verifierSources } from '../desktop/outils/video.ts';

test('la livraison refuse des binaires dont une seule bibliothèque manque ou diffère des sources épinglées', () => {
  const d = mkdtempSync(join(tmpdir(), 'studio-sources-'));
  const sommes = readFileSync('desktop/outils/video/sources.txt', 'utf8');
  try {
    mkdirSync(join(d, 'sources'));
    writeFileSync(join(d, 'sources/sources.txt'), sommes);
    // Le manifeste du lot ne doit pas pouvoir masquer une dépendance.
    writeFileSync(join(d, 'sources/ffmpeg.tar.xz'), 'archive modifiée');
    expect(() => verifierSources(d)).toThrow(/ffmpeg.tar.xz/);
    writeFileSync(join(d, 'sources/sources.txt'), '');
    expect(() => verifierSources(d)).toThrow(/recette/);
  } finally {
    rmSync(d, { recursive: true, force: true });
  }
});
