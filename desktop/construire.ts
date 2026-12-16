// Construit la coquille (main + preload). Les réglages de mise à jour sont figés dans le code au moment
// de la construction : l'app installée ne lit aucune variable pour changer de dépôt ou de clé.
// STUDIO_ESSAI_CONFIG (fichier JSON) ne sert qu'aux essais de mise à jour : dépôt local et clé jetable.
import { readFileSync } from 'node:fs';
import { CLES } from './src/cles.ts';

const essai = process.env.STUDIO_ESSAI_CONFIG;
const config = essai
  ? JSON.parse(readFileSync(essai, 'utf8'))
  : { depot: 'https://github.com/navidemad/studio-tiktok', cles: CLES, delai: 20_000, intervalle: 30 * 60_000 };
if (essai) console.warn(`Construction d’essai : mises à jour depuis ${config.depot}`);

const constructions: Bun.BuildConfig[] = [
  { entrypoints: ['src/main.ts'], format: 'esm', packages: 'external', naming: 'main.js' },
  { entrypoints: ['src/preload.ts'], format: 'cjs', external: ['electron'], naming: 'preload.cjs' },
];
for (const options of constructions) {
  const resultat = await Bun.build({ ...options, target: 'node', outdir: 'out', define: { __CONFIG__: JSON.stringify(config) } });
  if (!resultat.success) {
    for (const message of resultat.logs) console.error(message);
    process.exit(1);
  }
}
