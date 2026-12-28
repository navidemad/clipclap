/* Atelier de relecture : la page où l’utilisateur note ses remarques écran par écran. Procédure : skill studio-atelier.
   Usage : bun run atelier relever --tour 2 [--no-build] [--ecrans N06,E01]
           bun run atelier lire --tour 2 '^E0' [--boutons]
           bun run atelier assembler --tour 2 [--tous]
           bun run atelier essayer --tour 2 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { groupes } from '../essai/parcours-tino.mjs';
import { assembler, lireDocuments, lirePrecedent, positions, remplir, tailleJpeg } from './donnees.mjs';

process.chdir(resolve(import.meta.dirname, '../..'));
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    tour: { type: 'string' },
    ecrans: { type: 'string' },
    'no-build': { type: 'boolean' },
    boutons: { type: 'boolean' },
    tous: { type: 'boolean' },
  },
});
const [action, motif] = positionals;
const tour = Number(values.tour);
if (!['relever', 'lire', 'assembler', 'essayer'].includes(action) || !Number.isInteger(tour) || tour < 1)
  throw new Error('Usage : bun run atelier <relever|lire|assembler|essayer> --tour <numéro>');
const dossier = resolve('.output/atelier', `tour-${tour}`);
const images = `${dossier}/img${tour}`;
const lire = (nom) => readFileSync(`${dossier}/${nom}`, 'utf8');
const siPresent = (nom) => (existsSync(`${dossier}/${nom}`) ? lire(nom) : undefined);

const gabarit = `// Ce que la page demande à l’utilisateur. Positions : \`bun run atelier lire --tour ${tour} '<écran>'\`.
/** Repères jaunes : [x, y, largeur, hauteur, question, pastille?]. La pastille « bas » ou « coin » évite de cacher un texte. */
export const reperes = {
};
/** Ce qui a été fait de la remarque du tour précédent, en une phrase. */
export const faits = {
};
/** Écrans du tour précédent repris par un écran, quand sa référence a changé : { E05: ['E05', 'E04'] }. */
export const avant = {
};
/** Ordre des écrans d’un groupe, quand il ne suit pas les numéros. */
export const ordre = [];
`;

if (action === 'relever') {
  const { relever } = await import('./relever.mjs');
  const ecrans = values.ecrans?.split(',').map((e) => e.trim());
  const n = await relever({ dossier, images, ecrans, construit: values['no-build'] });
  if (!existsSync(`${dossier}/reperes.mjs`)) writeFileSync(`${dossier}/reperes.mjs`, gabarit);
  console.log(`${n} écrans dans ${dossier}. À remplir : ${dossier}/reperes.mjs`);
} else if (action === 'lire') {
  console.log(positions(JSON.parse(lire('releve.json')), new RegExp(motif ?? '.'), values.boutons));
} else if (action === 'assembler') {
  const releve = JSON.parse(lire('releve.json'));
  const precedent = siPresent('precedent.html') ?? siPresent('precedent.json');
  if (tour > 1 && !precedent) throw new Error(`Page du tour ${tour - 1} manquante : ${dossier}/precedent.html (skill studio-atelier).`);
  const { donnees, oubliees, sansRepere } = assembler({
    ...(await import(pathToFileURL(`${dossier}/reperes.mjs`).href)),
    tour,
    releve,
    groupes,
    tailles: new Map(Object.keys(releve.vues).map((id) => [id, tailleJpeg(readFileSync(`${images}/${id}.jpeg`))])),
    identite: {
      version: JSON.parse(readFileSync('desktop/package.json', 'utf8')).version,
      revision: execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim(),
      mention: 'Vrai film, images et vidéos produites par IA, services simulés',
    },
    precedent: precedent && lirePrecedent(precedent),
    remarques: lireDocuments(siPresent('remarques.txt') ?? ''),
    zones: lireDocuments(siPresent('zones.txt') ?? ''),
    tous: values.tous,
  });
  writeFileSync(`${dossier}/index.html`, remplir(readFileSync('scripts/atelier/page.html', 'utf8'), donnees));
  console.log(`${donnees.vues.length} écrans dans ${dossier}/index.html`);
  if (sansRepere.length) console.log(`Sans question : ${sansRepere.join(', ')}`);
  if (oubliees.length) console.log(`Remarques du tour ${tour - 1} sans écran pour y répondre : ${oubliees.join(', ')}`);
  console.log(`À publier avec la page :\n${donnees.vues.map((v) => `  img${tour}/${v.id}.jpeg`).join('\n')}`);
} else {
  const { essayer } = await import('./essayer.mjs');
  const planche = `${dossier}/controle.jpeg`;
  const { erreurs, vues } = await essayer({ dossier, planche });
  if (erreurs.length) {
    console.error(`✕ ${erreurs.join('\n✕ ')}`);
    process.exitCode = 1;
  } else console.log(`✓ ${vues} écrans essayés. Regarde ${planche} avant de publier.`);
}
