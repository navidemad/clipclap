// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { afterEach, expect, test, vi } from 'vitest';
import { groups, macNotice, scenarios, verifyBuild } from '../scripts/ci/local.mjs';
import { needsMac } from '../scripts/ci/versions.mjs';

test('un fichier Whisper modifié dans le paquet bloque la CI même si les sources sont correctes', () => {
  const read = (file) => Buffer.from(file.startsWith('.output') && basename(file).endsWith('.wasm') ? 'tronqué' : 'original');
  expect(() => verifyBuild('.', read)).toThrow(/\.wasm/);
});

// La liste écrite à la main avait oublié trois prompts : l’app aurait pu partir avec des consignes tronquées sans que rien ne le dise.
test('chaque texte envoyé aux IA est contrôlé dans le build, même ajouté plus tard', () => {
  const textes = readdirSync('src/public').filter((nom) => nom.endsWith('.txt'));
  expect(textes).toContain('prompt-calque.txt');
  for (const nom of textes) {
    const read = (file) => Buffer.from(file.startsWith('.output') && basename(file) === nom ? 'tronqué' : 'original');
    expect(() => verifyBuild('.', read), nom).toThrow(nom);
  }
});

test('la réussite du dernier groupe ne masque pas un échec et les autres profils terminent avant le prochain build', async () => {
  const finished = [];
  const all = scenarios(
    async (part) => {
      if (part === '2/3') throw new Error('profil indisponible');
      await new Promise((resolve) => setTimeout(resolve, 5));
      finished.push(part);
    },
    groups('linux', 'x64'),
  );
  await expect(all).rejects.toMatchObject({ errors: [expect.objectContaining({ message: expect.stringContaining('2/3') })] });
  expect(finished.sort()).toEqual(['1/3', '3/3', 'coquille']);
});

test('une installation du Studio laisse le lot IA indépendant du workspace', () => {
  const read = 'console.log(JSON.stringify(Bun.JSONC.parse(await Bun.file("bun.lock").text()).workspaces))';
  const locks = (cwd) => JSON.parse(execFileSync('bun', ['-e', read], { cwd, encoding: 'utf8' }));
  const studio = locks('.');
  const agents = locks('scripts/acp');
  expect(Object.keys(studio).sort()).toEqual(['', 'desktop']);
  expect(studio.desktop.version).toBe(JSON.parse(readFileSync('desktop/package.json', 'utf8')).version);
  expect(agents[''].dependencies['@agentclientprotocol/sdk']).toBeTruthy();
  expect(existsSync('desktop/bun.lock')).toBe(false);
});

afterEach(() => vi.unstubAllGlobals());

// Les libellés que suit l’app installée se vérifient dans `bun run ci` : sans ce groupe, un bouton renommé bloquerait la release.
test('le film complet passe dans la suite ordinaire du Mac, seul système à avoir sa transcription et son FFmpeg', () => {
  expect(groups('darwin', 'arm64')).toContain('film');
  expect(groups('linux', 'x64')).not.toContain('film');
});

test('une retouche d’écran se contente de la suite ordinaire, le paquet et ses dépendances exigent l’app installée', () => {
  expect(needsMac(['src/components/App.svelte', 'desktop/src/higgsfield.ts', 'desktop/essai/film.mjs', 'AGENTS.md'])).toBe(false);
  for (const file of [
    'bun.lock',
    'desktop/package.json',
    'desktop/outils/video/sources.txt',
    'scripts/acp/entree.mjs',
    'desktop/src/installer.ts',
  ])
    expect(needsMac(['README.md', file]), file).toBe(true);
});

test('tout code du bureau qui se comporte autrement une fois empaqueté impose l’app installée', () => {
  const sources = readdirSync('desktop/src', { recursive: true }).map((file) => `desktop/src/${file}`);
  const empaquete = sources.filter((file) => file.endsWith('.ts') && /isPackaged|resourcesPath/.test(readFileSync(file, 'utf8')));
  expect(empaquete.length).toBeGreaterThan(2);
  for (const file of empaquete) expect(needsMac([file]), file).toBe(true);
});

test('la suite signale la qualification Mac pour un fichier pas encore commité, sauf quand ci:mac la lance', () => {
  vi.stubGlobal('process', { ...process, platform: 'darwin', env: {} });
  const git = (commande) => ({ 'merge-base': 'abc\n', diff: 'src/lib/text.ts\n', 'ls-files': 'desktop/ressources/icone.icns\n' })[commande];
  expect(macNotice(git)).toContain('desktop/ressources/icone.icns');
  expect(macNotice((commande) => (commande === 'ls-files' ? '' : git(commande)))).toBeUndefined();
  vi.stubGlobal('process', { ...process, platform: 'darwin', env: { STUDIO_QUALIFICATION: '1' } });
  expect(macNotice(git)).toBeUndefined();
});
