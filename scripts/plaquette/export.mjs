import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { chromium } from 'playwright';
import { tailleEcran } from '../preview/ecran.mjs';
import { catalogue } from './catalogue.mjs';
import { parcours } from './parcours.mjs';
import { publier } from './planche.mjs';

const destination = '.output/plaquette';
const build = resolve('.output/studio');
// « max » : l’app agrandie sur cet écran. 1 180 px reste la plus petite fenêtre permise.
const ecran = tailleEcran();
const fenetres = { max: ecran, 1180: { width: 1180, height: ecran.height } };
const browser = await chromium.launch();
const dossier = mkdtempSync(`${destination}-`);
async function capturer(format) {
  const erreurs = [];
  const vues = [];
  const page = await browser.newPage({
    timezoneId: 'Europe/Paris',
    viewport: fenetres[format],
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  });
  await page.clock.setFixedTime(new Date('2026-12-16T13:00:00Z'));
  const session = await page.context().newCDPSession(page);
  page.setDefaultTimeout(7500);
  page.on('pageerror', (e) => erreurs.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') erreurs.push(m.text());
  });
  // Origine fictive pour IndexedDB. Aucun serveur ni profil d’Electron.
  await page.context().route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.href === 'http://127.0.0.1/clips') return route.fulfill({ contentType: 'text/html', body: '<!doctype html>' });
    if (url.href === 'http://127.0.0.1/encodeur.mjs')
      return route.fulfill({ path: 'node_modules/mediabunny/dist/bundles/mediabunny.min.mjs', contentType: 'text/javascript' });
    const path = resolve(build, `.${url.pathname}`);
    if (url.origin === 'http://127.0.0.1' && path.startsWith(build + sep)) return route.fulfill({ path });
    erreurs.push(`Requête refusée : ${url.origin}`);
    return route.abort();
  });
  await page.addInitScript({
    content: ['preview/stub', 'preview/demo', 'plaquette/donnees'].map((nom) => readFileSync(`scripts/${nom}.js`, 'utf8')).join('\n'),
  });
  // Isoler l’encodeur du lecteur déjà embarqué dans le Studio.
  await page.goto('http://127.0.0.1/clips');
  await page.evaluate(async () => {
    await studioDemo.video();
    await studioDemo.video('#357260', '#102039');
  });
  await parcours(page, async (id, titre, composant, cible, mode) => {
    if (!/^[A-Z]\d{2}$/.test(id)) throw new Error(`Référence invalide : ${id}`);
    const source = `src/components/${composant}.svelte`;
    if (!existsSync(source)) throw new Error(source);
    console.log(format, id, titre);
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
    const fichier = `${id}-${format}.png`;
    const fullPage = !fenetre && !mode;
    const png = await page.screenshot({ path: `${dossier}/${fichier}`, animations: 'disabled', fullPage });
    const aria = `${id}-${format}.aria.yml`;
    const modal = page.locator('dialog[open]');
    const ouvert = await modal.count();
    if (['I01', 'I02'].includes(id)) assert.equal(await page.getByRole('textbox', { name: 'Scénario IA', exact: true }).count(), 1, id);
    if (['S01', 'S02', 'A03', 'A04', 'I04', 'P01', 'M01', 'D04'].includes(id))
      assert.equal(await page.locator('li[aria-current=step]').count(), 1, id);
    // La page en cours est marquée une seule fois : le film dans le bandeau, ou Radar ou Réglages dans le rail.
    if (['P01', 'R01', 'R03', 'D01'].includes(id))
      assert.equal(
        await page.locator('header [aria-current=page], nav[aria-label="Navigation principale"] [aria-current=page]').count(),
        1,
        id,
      );
    if (['A03', 'A04'].includes(id)) assert.equal(await page.getByRole('img', { name: /^Image clé/ }).count(), 6, id);
    if (id === 'I04' || id === 'P01') {
      const bars = page.getByRole('progressbar');
      assert.equal(await bars.count(), 4, id);
      for (const bar of await bars.all()) {
        const now = await bar.getAttribute('aria-valuenow');
        const max = await bar.getAttribute('aria-valuemax');
        assert.ok(now !== null && Number(max) > 0 && Number(now) <= Number(max));
        assert.equal(await bar.getAttribute('aria-valuetext'), now + ' sur ' + max);
      }
    }
    if (['A03', 'A04', 'D04'].includes(id)) {
      const edits = page.getByRole('button', { name: /^Modifier · / });
      assert.equal(await edits.count(), id === 'D04' ? 1 : 2, id);
      if (id !== 'D04') {
        assert.ok(await page.locator('#turns h3').count());
        assert.equal(await page.locator('#turns h4').count(), 0);
      }
    }
    if (ouvert) {
      // ariaSnapshot parcourt aussi le DOM derrière showModal. Vérifier d’abord l’arbre fourni par Chromium.
      assert.ok(await modal.evaluate((el) => el.matches(':modal')), id);
      const { nodes } = await session.send('Accessibility.getFullAXTree');
      const roles = nodes.filter((n) => !n.ignored).map((n) => n.role.value);
      assert.equal(roles.filter((r) => r === 'dialog').length, 1, id);
      assert.deepEqual(
        roles.filter((r) => ['banner', 'contentinfo', 'main', 'complementary'].includes(r)),
        [],
        id,
      );
      assert.equal(await modal.getByRole('button', { name: /^Fermer/ }).count(), 1, id);
    }
    writeFileSync(`${dossier}/${aria}`, await (ouvert ? modal : page.locator('body')).ariaSnapshot());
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
  const vues = catalogue(await capturer('max'), await capturer(1180));
  for (const { id, captures } of vues) {
    const arbre = (format) => readFileSync(`${dossier}/${captures[format].aria}`, 'utf8');
    assert.equal(arbre(1180), arbre('max'), id);
  }
  const manifeste = {
    version: JSON.parse(readFileSync('desktop/package.json', 'utf8')).version,
    revision: execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim(),
    modifie: !!execFileSync('git', ['status', '--porcelain']).length,
    navigateur: browser.version(),
    fenetres,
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
