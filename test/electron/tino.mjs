// Gestes communs au parcours automatique de Tino (studio.mjs) et à l’app simulée (scripts/essai/app-simulee.mjs).
import { CLE_ESSAI } from './faux-higgsfield.mjs';
import { ouvrirProjets } from './lancement.mjs';

/** La clé d’essai ne passe pas par le trousseau du système, qui pourrait demander un accord. */
export const simulerCoffre = (app) =>
  app.evaluate(({ safeStorage }) => {
    safeStorage.encryptStringAsync = async (texte) => Buffer.from(texte);
    safeStorage.decryptStringAsync = async (octets) => ({ result: octets.toString() });
  });

export async function ouvrirTino(page) {
  await ouvrirProjets(page);
  await page.locator('nav[aria-label=Projets] [data-project]').click();
}

/** Restaure le film proposé à l’ouverture, puis choisit Happy Wan avec la clé d’essai. */
export async function restaurerTino(app, page) {
  await simulerCoffre(app);
  await page.getByRole('button', { name: 'Restaurer une copie' }).click();
  await page.getByRole('button', { name: /^Valider les/ }).waitFor();
  await page.evaluate(async (cle) => {
    await window.studio.higgsfield.enregistrer(cle);
    await window.studio.stockage.ecrire({ settings: { moteurVideo: 'wan' } });
  }, CLE_ESSAI);
  await page.reload();
  await ouvrirTino(page);
}
