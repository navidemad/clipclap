// Rejoue le parcours de « Le garage de Tino », capture chaque écran et note où se trouve chaque élément.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { capturer } from '../essai/capture.mjs';
import { parcourir } from '../essai/parcours-tino.mjs';
import { construire, ouvrirSimulee } from '../essai/simulee.mjs';

const elementsVisibles = () => {
  const racine = [...document.querySelectorAll('dialog[open], :popover-open')].at(-1) ?? document.body;
  const utiles =
    /^(DIALOG|SECTION|ARTICLE|ASIDE|NAV|HEADER|FOOTER|DETAILS|SUMMARY|H1|H2|H3|H4|BUTTON|A|TEXTAREA|SELECT|INPUT|FIELDSET|UL|OL|VIDEO|TABLE|LABEL)$/;
  return [racine, ...racine.querySelectorAll('*')]
    .filter((e) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true }))
    .flatMap((e) => {
      const r = e.getBoundingClientRect();
      if (r.width < 20 || r.height < 12) return [];
      const style = getComputedStyle(e);
      const encadre = parseFloat(style.borderTopWidth) > 0 && style.borderTopColor !== 'rgba(0, 0, 0, 0)' && r.height > 40;
      if (!utiles.test(e.tagName) && !e.getAttribute('role') && !encadre) return [];
      return [
        {
          balise: e.tagName.toLowerCase(),
          role: e.getAttribute('role'),
          boite: [r.x, r.y, r.width, r.height].map(Math.round),
          texte: (e.getAttribute('aria-label') || e.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 60),
        },
      ];
    });
};

/** Sert à arrêter le parcours une fois les écrans demandés capturés. */
class Fini extends Error {}

export async function relever({ dossier, images, ecrans, construit }) {
  if (!construit) construire();
  mkdirSync(images, { recursive: true });
  const fichier = `${dossier}/releve.json`;
  // Refaire quelques écrans garde les autres.
  const releve = ecrans && existsSync(fichier) ? JSON.parse(readFileSync(fichier, 'utf8')) : { vues: {} };
  const reste = ecrans && new Set(ecrans);
  const simulee = await ouvrirSimulee();
  const { page, erreurs } = simulee;
  try {
    page.setDefaultTimeout(10000);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    releve.fenetre = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
    const photo = async (id, titre, composant, { cible } = {}) => {
      if (reste && !reste.has(id)) return;
      const source = `src/components/${composant}.svelte`;
      if (!existsSync(source)) throw new Error(`Composant introuvable : ${source}`);
      await capturer(page, `${images}/${id}.jpeg`, { cible });
      const boite = await cible?.boundingBox();
      releve.vues[id] = {
        titre,
        source,
        cible: boite && [boite.x, boite.y, boite.width, boite.height].map(Math.round),
        elements: await page.evaluate(elementsVisibles),
      };
      console.log(id, titre);
      reste?.delete(id);
      if (reste && !reste.size) throw new Fini();
    };
    try {
      await parcourir({ ...simulee, photo, ouvert() {} });
    } catch (e) {
      if (!(e instanceof Fini)) throw e;
    }
    if (reste?.size) throw new Error(`Écrans absents du parcours : ${[...reste].join(', ')}`);
    if (erreurs.length) throw new Error(`Erreurs dans la page : ${erreurs.join(' ; ')}`);
  } finally {
    writeFileSync(fichier, JSON.stringify(releve));
    await simulee.fermer();
  }
  return Object.keys(releve.vues).length;
}
