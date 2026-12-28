// Visite de la vraie app avec « Le garage de Tino » : chaque écran, puis chaque sous-réglage qu’il cache (volet, menu, fenêtre, onglet).
// Aucune dépense : Happy Wan est simulé et les agents IA sont absents. Résultat dans .output/visite.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { catalogue } from '../plaquette/catalogue.mjs';
import { publier } from '../plaquette/planche.mjs';
import { capturer } from './capture.mjs';
import { groupes, parcourir } from './parcours-tino.mjs';
import { construire, ouvrirSimulee } from './simulee.mjs';

process.chdir(resolve(import.meta.dirname, '../..'));
const destination = '.output/visite';

// Réglages repérés mais laissés fermés, avec la raison. Tout autre réglage non ouvert est signalé à la fin.
const ecartes = {
  'Écouter les dialogues': 'télécharge le modèle de transcription',
  'Refaire la vidéo de la scène': 'même fenêtre de prix que A14',
  'Refaire la vidéo': 'même fenêtre de prix que A14',
};

if (!process.argv.includes('--no-build')) construire();
mkdirSync('.output', { recursive: true });
const dossier = mkdtempSync(`${destination}-`);
const vues = [];
const caches = new Map();
let simulee;
let browser;
try {
  simulee = await ouvrirSimulee();
  const { page, erreurs, faux } = simulee;
  page.setDefaultTimeout(10000);
  await page.emulateMedia({ reducedMotion: 'reduce' });

  /** Volets et boutons ouvrant une fenêtre ou un menu, dans la vue affichée. Les scènes et personnages répètent le même réglage. */
  const reperer = () =>
    page.evaluate(() => {
      const racine = [...document.querySelectorAll('dialog[open]')].at(-1) ?? document.querySelector('main');
      return [...(racine?.querySelectorAll('summary, [aria-haspopup]') ?? [])]
        .filter((e) => e.checkVisibility({ visibilityProperty: true }))
        .map((e) => ({
          texte: e.getAttribute('aria-label') || e.textContent,
          ouvert: !!e.closest('details')?.open || e.ariaExpanded === 'true',
        }));
    });
  const nommer = (texte) =>
    texte
      .split(/ · | : /)[0]
      .replace(/^(\s*Agrandir) .*/s, '$1')
      .replace(/[\d✓()]+/g, '')
      .replace(/\s+/g, ' ')
      .trim();

  /** @param {{ cible?: import('playwright').Locator }} options `cible` cadre un réglage précis, sinon la page entière. */
  const photo = async (id, titre, composant, { cible } = {}) => {
    const source = `src/components/${composant}.svelte`;
    if (!existsSync(source)) throw new Error(`Composant introuvable : ${source}`);
    console.log(id, titre);
    const fichier = `${id}.jpeg`;
    const image = await capturer(page, `${dossier}/${fichier}`, { cible });
    for (const { texte, ouvert } of await reperer()) {
      const nom = nommer(texte);
      caches.set(nom, caches.get(nom) || ouvert);
    }
    vues.push({ id, titre, source, capture: { fichier, octets: image.length } });
  };
  await parcourir({ ...simulee, photo, ouvert: (texte) => caches.set(nommer(texte), true) });

  if (erreurs.length) throw new Error(`Erreurs dans la page : ${erreurs.join(' ; ')}`);
  if (faux.refus.length) throw new Error(`Demandes mal formées : ${faux.refus.join(' ; ')}`);
  const restants = [...caches].filter(([nom, ouvert]) => !ouvert && !ecartes[nom]).map(([nom]) => nom);
  const manifeste = {
    version: JSON.parse(readFileSync('desktop/package.json', 'utf8')).version,
    revision: execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim(),
    modifie: !!execFileSync('git', ['status', '--porcelain']).length,
    fenetre: await page.evaluate(() => ({ width: innerWidth, height: innerHeight })),
    vues: catalogue(vues, groupes.map((g) => g.codes).join('')),
    mention: 'Vrai film, images et vidéos produites par IA, services simulés',
    // Un réglage ajouté à l’app apparaît ici tant que la visite ne l’ouvre pas.
    nonOuverts: restants,
  };
  writeFileSync(`${dossier}/manifest.json`, JSON.stringify(manifeste, null, 2));
  browser = await chromium.launch();
  await publier(browser, dossier, manifeste, groupes);
  rmSync(destination, { recursive: true, force: true });
  renameSync(dossier, destination);
  console.log(`${vues.length} vues dans ${destination}/Studio.html`);
  if (restants.length) console.log(`Réglages vus mais pas ouverts : ${restants.join(', ')}`);
} catch (e) {
  await simulee?.page.screenshot({ path: '.output/visite-echec.png' }).catch(() => {});
  throw e;
} finally {
  await browser?.close();
  await simulee?.fermer();
  rmSync(dossier, { recursive: true, force: true });
}
