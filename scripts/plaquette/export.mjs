import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { chromium } from 'playwright';
import { catalogue } from './catalogue.mjs';
import { parcours } from './parcours.mjs';
import { publier } from './planche.mjs';

const destination = '.output/plaquette';
const build = resolve('.output/studio');
const browser = await chromium.launch();
const dossier = mkdtempSync(`${destination}-`);
async function capturer(width) {
  const erreurs = [];
  const vues = [];
  const page = await browser.newPage({ viewport: { width, height: 1000 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
  page.setDefaultTimeout(7500);
  page.on('pageerror', (e) => erreurs.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') erreurs.push(m.text());
  });
  // Origine fictive pour IndexedDB. Aucun serveur ni profil d’Electron.
  await page.context().route('**/*', (route) => {
    const url = new URL(route.request().url());
    const path = resolve(build, `.${url.pathname}`);
    if (url.origin === 'http://127.0.0.1' && path.startsWith(build + sep)) return route.fulfill({ path });
    erreurs.push(`Requête refusée : ${url.origin}`);
    return route.abort();
  });
  await page.addInitScript({
    content: ['preview/stub', 'preview/demo', 'plaquette/donnees'].map((nom) => readFileSync(`scripts/${nom}.js`, 'utf8')).join('\n'),
  });
  await parcours(page, async (id, titre, composant, cible, mode) => {
    if (!/^[A-Z]\d{2}$/.test(id)) throw new Error(`Référence invalide : ${id}`);
    const source = `src/components/${composant}.svelte`;
    if (!existsSync(source)) throw new Error(source);
    console.log(width, id, titre);
    const repere = typeof cible === 'string' ? page.locator(cible) : cible;
    await repere.waitFor();
    await page.mouse.move(0, 0);
    const fenetre = (await page.locator('dialog[open], :popover-open').count()) > 0;
    if (mode === 'section') await repere.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    else if (!fenetre) await page.evaluate(() => window.scrollTo(0, 0));
    await page.locator('[role=status].fixed.opacity-100').waitFor({ state: 'hidden' });
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all(
        [...document.images]
          .filter((img) => img.getClientRects().length)
          .map((img) => {
            img.loading = 'eager';
            return img.decode();
          }),
      );
    });
    const fichier = `${id}-${width}.png`;
    const fullPage = !fenetre && !mode;
    const png = await page.screenshot({ path: `${dossier}/${fichier}`, animations: 'disabled', fullPage });
    const aria = `${id}-${width}.aria.yml`;
    writeFileSync(`${dossier}/${aria}`, await page.locator('body').ariaSnapshot());
    if (erreurs.length) throw new Error(erreurs.join('\n'));
    vues.push({
      id,
      titre,
      source,
      capture: { fichier, aria, hauteur: png.readUInt32BE(20), cadrage: fenetre ? 'fenêtre' : (mode ?? 'page') },
    });
  });
  await page.close();
  return vues;
}
try {
  const vues = catalogue(await capturer(1440), await capturer(1180));
  const manifeste = {
    version: JSON.parse(readFileSync('desktop/package.json', 'utf8')).version,
    revision: execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim(),
    modifie: !!execFileSync('git', ['status', '--porcelain']).length,
    navigateur: browser.version(),
    hauteurFenetre: 1000,
    vues,
  };
  writeFileSync(`${dossier}/manifest.json`, JSON.stringify(manifeste, null, 2));
  await publier(browser, dossier, manifeste);
  rmSync(destination, { force: true, recursive: true });
  renameSync(dossier, destination);
  console.log(`${vues.length} références dans ${destination}`);
} finally {
  await browser.close();
  rmSync(dossier, { force: true, recursive: true });
}
