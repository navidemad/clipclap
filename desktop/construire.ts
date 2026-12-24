// Construit la coquille (main + preload). Les réglages de mise à jour sont figés dans le code au moment
// de la construction : l'app installée ne lit aucune variable pour changer de dépôt ou de clé.
// STUDIO_ESSAI_CONFIG (fichier JSON) ne sert qu'aux essais de mise à jour : dépôt local et clé jetable.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { compilerLiaison } from './cache-aot.ts';
import { avecCache } from './cache-dev.ts';
import { CLES } from './src/cles.ts';
import { empreinteOutils } from './src/outils-recette.ts';

const essai = process.env.STUDIO_ESSAI_CONFIG;
// Les outils IA attendus par cette coquille : ceux de scripts/acp/bun.lock à cette révision.
const acp = resolve(import.meta.dir, '..', 'scripts', 'acp');
const outils = empreinteOutils(acp);
// Bun AOT compile uniquement pour le poste courant. Les CLI natifs restent dans le lot signé.
const destination = resolve(import.meta.dir, '../.output/liaison');
mkdirSync(destination, { recursive: true });
const binaire = resolve(destination, process.platform === 'win32' ? 'liaison.exe' : 'liaison');
const executer = (args: string[]) => execFileSync(process.execPath, args, { cwd: acp, stdio: 'inherit' });
const dev = process.argv.includes('--dev') && !essai && !process.env.CI;
// L’essai du film dans l’app de développement a sa propre sortie et sa liaison simulée : out/ et la vraie liaison
// servent au même moment aux autres parcours.
const { sortie = 'out', ...reglages } = essai
  ? JSON.parse(readFileSync(essai, 'utf8'))
  : { depot: 'https://github.com/navidemad/clipclap', cles: CLES, delai: 20_000, intervalle: 30 * 60_000 };
if (sortie === 'out') compilerLiaison(acp, binaire, executer, dev ? Bun.revision : undefined);
const config = { ...reglages, outils };
if (essai) console.warn(`Construction d’essai : mises à jour depuis ${config.depot}`);

const constructions: Bun.BuildConfig[] = [
  { entrypoints: ['src/moteur/processus.ts'], format: 'esm', packages: 'external', naming: 'processus.js' },
  {
    entrypoints: [essai && config.parcours ? '../test/electron/pilote-paquet.mjs' : 'src/main.ts'],
    format: 'esm',
    packages: 'external',
    naming: 'main.js',
  },
  { entrypoints: ['src/preload.ts'], format: 'cjs', external: ['electron'], naming: 'preload.cjs' },
];
async function construireBureau() {
  const imports = new Set<string>();
  for (const options of constructions) {
    const resultat = await Bun.build({
      ...options,
      metafile: dev,
      target: 'node',
      outdir: sortie,
      define: { __CONFIG__: JSON.stringify(config) },
    });
    if (!resultat.success) {
      for (const message of resultat.logs) console.error(message);
      process.exit(1);
    }

    if (resultat.metafile) for (const path of Object.keys(resultat.metafile.inputs)) imports.add(resolve(path));
  }
  return [...imports];
}
if (dev)
  await avecCache(
    resolve('..'),
    'Electron',
    resolve('out'),
    ['construire.ts', 'package.json', 'tsconfig.json', '../tsconfig.json'].map((n) => resolve(n)),
    [Bun.revision, config],
    construireBureau,
  );
else await construireBureau();
