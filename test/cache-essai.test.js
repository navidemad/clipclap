// @vitest-environment node
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { cachedFile, cacheKeys, prepareMacSources, sourcesKey } from '../scripts/release/cache-essai.mjs';
import { sourceName } from '../scripts/release/qualifier.mjs';

let dir;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'cache-studio-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

test.each(['darwin-arm64', 'win32-x64'])(
  'un changement d’agent conserve FFmpeg, une nouvelle recette invalide les deux lots sur %s',
  (target) => {
    for (const path of [
      'desktop/outils',
      'desktop/src/outils-recette.ts',
      'scripts/acp/bun.lock',
      'scripts/acp/package.json',
      'scripts/release/video-mac.mjs',
      '.github/workflows/desktop.yml',
    ]) {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      cpSync(path, join(dir, path), { recursive: true });
    }
    const keys = () => cacheKeys(dir, target, '1.4.5');
    const first = keys();
    expect(cacheKeys(dir, target, '1.5.0').tools).not.toBe(first.tools);
    writeFileSync(join(dir, 'scripts/acp/bun.lock'), 'autres agents');
    const agents = keys();
    expect(agents.ffmpeg).toBe(first.ffmpeg);
    expect(agents.tools).not.toBe(first.tools);
    writeFileSync(join(dir, 'desktop/outils/video/sources.txt'), 'autre FFmpeg');
    expect(keys().ffmpeg).not.toBe(first.ffmpeg);
    expect(keys().tools).not.toBe(agents.tools);
  },
);

test('la copie est indépendante du worktree et des octets altérés imposent de reconstruire avant tout lancement', () => {
  const file = join(dir, 'lot');
  const build = vi.fn(() => writeFileSync(file, 'original'));
  const load = () => cachedFile(dir, 'recette', file, build);
  load();
  writeFileSync(file, 'modification locale');
  load();
  expect(readFileSync(file, 'utf8')).toBe('original');
  expect(build).toHaveBeenCalledOnce();
  writeFileSync(join(dir, 'recette/archive'), 'corruption');
  load();
  expect(build).toHaveBeenCalledTimes(2);
  expect(readFileSync(file, 'utf8')).toBe('original');
});

test('un échec laisse la prochaine tentative libre et deux compilations concurrentes conservent le premier lot complet', () => {
  const file = join(dir, 'lot');
  expect(() =>
    cachedFile(dir, 'recette', file, () => {
      writeFileSync(file, 'incomplet');
      throw new Error('interruption');
    }),
  ).toThrow('interruption');
  expect(existsSync(join(dir, 'recette'))).toBe(false);
  const other = join(dir, 'autre');
  cachedFile(dir, 'recette', file, () => {
    cachedFile(dir, 'recette', other, () => writeFileSync(other, 'premier'));
    writeFileSync(file, 'second');
  });
  cachedFile(dir, 'recette', file, () => {
    throw new Error('recompilation inutile');
  });
  expect(readFileSync(file, 'utf8')).toBe('premier');
});

// Une archive périmée livrerait les avis de licence d’une autre version d’Electron.
test('les sources de lecture suivent la recette, les avis et la version d’Electron, sans rien retélécharger sinon', () => {
  const projet = join(dir, 'projet');
  const outils = join(projet, 'desktop/outils');
  mkdirSync(outils, { recursive: true });
  const manifeste = join(projet, 'desktop/package.json');
  const electron = (version) => writeFileSync(manifeste, JSON.stringify({ devDependencies: { electron: version } }));
  electron('46.0.0');
  writeFileSync(join(outils, 'FFmpeg.txt'), 'avis');
  const recette = (texte) =>
    writeFileSync(
      join(outils, 'sources-electron.sh'),
      `mkdir "$1"; printf %s "${texte}" > "$1/${sourceName(projet)}"; echo x >> ../appels`,
    );
  recette('un');
  const cache = join(dir, 'cache');
  const lire = (nom) => {
    prepareMacSources(projet, join(dir, nom), cache);
    return readFileSync(join(dir, nom, sourceName(projet)), 'utf8');
  };
  const appels = () => readFileSync(join(dir, 'appels'), 'utf8').split('x').length - 1;
  expect([lire('a'), lire('b'), appels()]).toEqual(['un', 'un', 1]);
  recette('deux');
  expect([lire('c'), appels()]).toEqual(['deux', 2]);
  const cle = sourcesKey(projet);
  writeFileSync(join(outils, 'FFmpeg.txt'), 'avis corrigé');
  const avis = sourcesKey(projet);
  electron('46.0.1');
  expect(new Set([cle, avis, sourcesKey(projet)]).size).toBe(3);
});

// Signer un à un les fichiers de langue prenait 11 s par paquet. La liaison est un exécutable et doit rester signée avec l’application.
test('la signature Mac saute les ressources mais jamais un exécutable', () => {
  const { mac, extraResources } = JSON.parse(readFileSync('desktop/package.json', 'utf8')).build;
  const ignore = (chemin) => mac.signIgnore.some((motif) => new RegExp(motif).test(`/paquets/ClipClap.app/Contents/${chemin}`));
  expect(ignore('Frameworks/Electron Framework.framework/Versions/A/Resources/fr.lproj/locale.pak')).toBe(true);
  expect(ignore('Resources/contenu/icon128.png')).toBe(true);
  expect(extraResources.map((r) => r.to)).toContain('liaison');
  for (const code of [
    'Resources/liaison/liaison',
    'MacOS/ClipClap',
    'Frameworks/ClipClap Helper.app',
    'Frameworks/Electron Framework.framework/Versions/A/Libraries/libffmpeg.dylib',
  ])
    expect(ignore(code)).toBe(false);
});
