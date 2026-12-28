import { readFileSync, writeFileSync } from 'node:fs';
import { extname } from 'node:path';
import { pathToFileURL } from 'node:url';

const plaquette = [
  { codes: 'S', nom: 'Source et personnages', question: 'Comment commencer avec un lien, un fichier ou seulement du texte ?' },
  { codes: 'A', nom: 'Adaptation', question: 'Que reçoit l’IA et que peut-on encore modifier ?' },
  { codes: 'I', nom: 'Import', question: 'Comment vérifier les scènes avant de lancer la production ?' },
  { codes: 'P', nom: 'Production', question: 'Où en est le film et comment reprendre après un échec ?' },
  { codes: 'Q', nom: 'Contrôle par l’IA', question: 'Comment décider si une prise est utilisable ?' },
  { codes: 'MF', nom: 'Montage et projets', question: 'Que verra le public et que peut-on encore corriger ?' },
  { codes: 'R', nom: 'Réglages', question: 'Quels choix ont un effet sur le prochain film ?' },
  { codes: 'D', nom: 'Dépannage et kit UI', question: 'Les états sont-ils cohérents et les erreurs compréhensibles ?' },
];

export function planche({ version, revision, modifie, fenetre, vues, mention }, image, groupes = plaquette) {
  const edition = `v${version}  /  ${revision}${modifie ? ' + modifications locales' : ''}`;
  const donnees = {
    edition,
    mention,
    ecran: `${fenetre.width} × ${fenetre.height}`,
    groupes,
    vues: vues.map(({ id, titre, source, capture }) => {
      if (!groupes.some((g) => g.codes.includes(id[0]))) throw new Error(`Groupe manquant pour ${id}`);
      return { id, titre, source, image: image(capture.fichier) };
    }),
  };
  const modele = readFileSync('scripts/plaquette/planche.html', 'utf8');
  return modele.replace('"__STUDIO__"', () => JSON.stringify(donnees).replaceAll('<', '\\u003c'));
}

export async function publier(browser, dossier, manifeste, groupes) {
  const page = await browser.newPage({ viewport: { width: 1800, height: 1000 }, deviceScaleFactor: 2 });
  const html = `${dossier}/Studio.html`;
  writeFileSync(
    html,
    planche(manifeste, (nom) => `data:image/${extname(nom).slice(1)};base64,${readFileSync(`${dossier}/${nom}`, 'base64')}`, groupes),
  );
  await page.goto(pathToFileURL(html).href);
  await page.locator('#aide').evaluate((el) => {
    el.textContent = 'Vue d’ensemble de l’app agrandie. Les pages longues continuent dans Studio.html.';
  });
  const vignettes = page.locator('section img');
  if ((await vignettes.count()) !== manifeste.vues.length) throw new Error('Planche incomplète');
  await vignettes.evaluateAll((images) => Promise.all(images.map((img) => img.decode())));
  await page.screenshot({ path: `${dossier}/Studio.png`, fullPage: true });
  await page.close();
}
