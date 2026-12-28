// Prototype macOS autonome. Aucun appel de génération sans le drapeau --generer.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Window } from 'happy-dom';
import { lancer as lancerAgent } from './agent.mjs';
import { verifierPNG } from './gardes.mjs';
import { promptImage } from './lecture.mjs';
import { demandeImage } from './protocole.mjs';

const lancer = (agent, prompt, options) => lancerAgent(agent, prompt, { ...options, adaptateur: [join(import.meta.dir, 'entree.mjs')] });

async function main([mode, planche, dossier, ...reste]) {
  if (mode === '--verifier' && !planche) {
    console.log((await lancer('codex')).avant);
    return;
  }
  if (mode !== '--generer' || !planche || !dossier || reste.length)
    throw new Error('Utilise --verifier ou --generer planche.png nouveau-dossier');
  const reference = readFileSync(planche);
  verifierPNG(reference);
  const sortie = resolve(dossier);
  mkdirSync(sortie, { mode: 0o700 });
  const sauver = (nom, contenu) => writeFileSync(join(sortie, nom), contenu, { flag: 'wx', mode: 0o600 });
  const exemple = readFileSync(join(import.meta.dir, '../../test/fixtures/replique-fr.md'), 'utf8');
  const brief = readFileSync(join(import.meta.dir, 'brief.txt'), 'utf8');
  const scenario = await lancer('codex', [{ type: 'text', text: `${brief}\n${exemple}` }], { modeTexte: true });
  sauver('scenario.md', scenario.texte);
  if (scenario.apres.erreur) throw new Error(scenario.apres.erreur);
  globalThis.DOMParser = new Window().DOMParser;
  const description = promptImage(scenario.texte);
  const illustration = await lancer('codex', [
    {
      type: 'text',
      text: demandeImage(description),
    },
    { type: 'image', mimeType: 'image/png', data: reference.toString('base64') },
  ]);
  const dimensions = verifierPNG(illustration.image);
  sauver('image.png', illustration.image);
  const bilan = ({ avant, apres }) => ({ avant, apres });
  sauver('controle.json', JSON.stringify({ scenario: bilan(scenario), image: bilan(illustration), dimensions }, null, 2));
  if (illustration.apres.erreur) throw new Error(illustration.apres.erreur);
  console.log('Scène complète et PNG enregistré', dimensions);
}
await main(process.argv.slice(2)).catch((erreur) => {
  console.error(erreur.message);
  process.exitCode = 1;
});
