import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const groupes = [
  { codes: 'S', nom: 'Source et personnages', question: 'Comment commencer avec un lien, un fichier ou seulement du texte ?' },
  { codes: 'A', nom: 'Adaptation', question: 'Que reçoit l’IA et que peut-on encore modifier ?' },
  { codes: 'I', nom: 'Import', question: 'Comment vérifier les scènes avant de lancer la production ?' },
  { codes: 'P', nom: 'Production', question: 'Où en est le film et comment reprendre après un échec ?' },
  { codes: 'Q', nom: 'Contrôle qualité', question: 'Comment décider si une prise est utilisable ?' },
  { codes: 'MF', nom: 'Montage et projets', question: 'Que verra le public et que peut-on encore corriger ?' },
  { codes: 'R', nom: 'Réglages', question: 'Quels choix ont un effet sur le prochain film ?' },
  { codes: 'D', nom: 'Dépannage et kit UI', question: 'Les états sont-ils cohérents et les erreurs compréhensibles ?' },
];

export function planche({ version, revision, modifie, fenetres, vues }, image) {
  const edition = `v${version}  /  ${revision}${modifie ? ' + modifications locales' : ''}`;
  const donnees = {
    edition,
    ecran: fenetres.max.width,
    groupes,
    vues: vues.map(({ id, titre, source, captures }) => {
      if (!groupes.some((g) => g.codes.includes(id[0]))) throw new Error(`Groupe manquant pour ${id}`);
      return { id, titre, source, max: image(captures.max.fichier), 1180: image(captures[1180].fichier) };
    }),
  };
  const modele = readFileSync('scripts/plaquette/planche.html', 'utf8');
  return modele.replace('"__STUDIO__"', () => JSON.stringify(donnees).replaceAll('<', '\\u003c'));
}

export async function publier(browser, dossier, manifeste) {
  const page = await browser.newPage({ viewport: { width: 1800, height: 1000 }, deviceScaleFactor: 2 });
  copyFileSync('scripts/plaquette/REVUE.md', `${dossier}/REVUE.md`);
  const html = `${dossier}/Studio.html`;
  writeFileSync(
    html,
    planche(manifeste, (nom) => `data:image/png;base64,${readFileSync(`${dossier}/${nom}`, 'base64')}`),
  );
  await page.goto(pathToFileURL(html).href);
  await page.locator('#aide').evaluate((el) => {
    el.textContent = 'Vue d’ensemble de l’app agrandie. Les pages longues continuent dans Studio.html, disponible aussi à 1 180 px.';
  });
  const vignettes = page.locator('section img');
  if ((await vignettes.count()) !== manifeste.vues.length) throw new Error('Planche incomplète');
  await vignettes.evaluateAll((images) => Promise.all(images.map((img) => img.decode())));
  await page.screenshot({ path: `${dossier}/Studio.png`, fullPage: true });
  // Vérifier aussi la seconde série, qui n’est pas chargée dans la grille.
  await page.locator('section button').first().click();
  await page.locator('#largeur').click();
  const etroite = await page.locator('dialog img').evaluate(async (img) => {
    await img.decode();
    return img.naturalWidth;
  });
  if (etroite !== 1180) throw new Error('La capture étroite est indisponible');
  await page.close();
}
