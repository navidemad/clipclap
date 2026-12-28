import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { _electron } from 'playwright';

let simulation;
function servicesHorsLigne() {
  if (!simulation) {
    const dir = mkdtempSync(join(tmpdir(), 'studio-services-'));
    process.once('exit', () => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));
    const exe = join(dir, process.platform === 'win32' ? 'services.exe' : 'services');
    execFileSync('bun', ['compile', resolve('test/electron/services-hors-ligne.mjs'), '--outfile', exe], { stdio: 'pipe' });
    simulation = exe;
  }
  return simulation;
}

// Seuls les essais de fermeture et de réouverture ont besoin d'une vraie transition isVisible().
export async function lancerElectron({ env, reouverture = false, ...options }) {
  if (options.args?.includes('--host-resolver-rules=MAP * ~NOTFOUND')) {
    env = { ...env, STUDIO_SERVICES: servicesHorsLigne() };
  }
  const mode = process.env.STUDIO_VISIBLE === '1' ? 'visible' : reouverture ? 'inactive' : 'masquee';
  const app = await _electron.launch({
    ...options,
    // Une liaison encore en cours à la fin du test ne doit pas ouvrir un dialogue système.
    env: { ...process.env, STUDIO_FERMETURE: 'quitter', ...env, STUDIO_FENETRES_ESSAI: mode },
  });
  try {
    // Même une fenêtre masquée peut lancer Terminal ou cmd.exe hors du profil jetable.
    await app.evaluate(({ shell }) => {
      const ouvertures = [];
      shell.openPath = async (chemin) => {
        ouvertures.push(chemin);
        return '';
      };
      shell.openPath.ouvertures = ouvertures;
    });
    // L’écran virtuel de la CI Linux n’a pas de gestionnaire de fenêtres : maximize() n’y fait rien, et les essais jugeaient
    // une fenêtre de 1280 × 1000 qu’aucun utilisateur n’ouvre.
    if (mode === 'visible' && process.platform === 'linux') {
      await app.evaluate(({ BrowserWindow, screen }) => {
        const agrandir = (w) => w.setBounds(screen.getPrimaryDisplay().workArea);
        BrowserWindow.prototype.maximize = function () {
          agrandir(this);
        };
        // La fenêtre a pu s’ouvrir avant ce remplacement.
        for (const w of BrowserWindow.getAllWindows()) if (w.isVisible()) agrandir(w);
      });
    }
    return app;
  } catch (error) {
    await app.close();
    throw error;
  }
}

// Si le lancement échoue avant de rendre l’app au test, son bloc finally ne peut pas libérer le profil Windows.
export async function attendreStudio(app, profil, delai = 30000) {
  let page;
  const erreurs = [];
  try {
    // Un film dont une vidéo payée attend ouvre aussi l’atelier, caché : il est parfois la première fenêtre, puis se referme.
    const studio = (p) => p.url().startsWith('studio://app/studio.html');
    await app.firstWindow();
    for (const fin = Date.now() + 30000; !page && Date.now() < fin; await new Promise((ok) => setTimeout(ok, 50)))
      page = app.windows().find(studio);
    assert.ok(page, 'La fenêtre du studio ne s’est pas ouverte');
    page.on('pageerror', (e) => erreurs.push(String(e)));
    await page.getByRole('heading', { name: /^(Nouveau projet|Préparation)$/ }).waitFor({ timeout: delai });
    return { app, page, erreurs };
  } catch (e) {
    const texte = await page
      ?.locator('body')
      .innerText({ timeout: 1000 })
      .catch(() => '');
    await app.close();
    throw new Error(`Démarrage du profil ${profil} impossible (${texte?.slice(0, 200) ?? ''}, ${erreurs.join(', ')})`, { cause: e });
  }
}

// Interroger les fenêtres natives : le DOM doit rester visible pour les clics et les captures.
export async function verifierDiscretion(app, nombre, { reouverture = false } = {}) {
  const visible = process.env.STUDIO_VISIBLE === '1';
  const etat = await app.evaluate(({ app, BrowserWindow }) => ({
    dock: app.dock?.isVisible(),
    fenetres: BrowserWindow.getAllWindows().map((w) => ({
      visible: w.isVisible(),
      active: w.isFocused(),
      activable: w.isFocusable?.(),
      opacite: w.getOpacity(),
    })),
  }));
  assert.equal(etat.fenetres.length, nombre);
  if (!visible && process.platform === 'darwin') assert.equal(etat.dock, false);
  for (const w of etat.fenetres) {
    assert.equal(w.visible, visible || reouverture);
    if (!visible) assert.equal(w.active, false, 'Le test ne doit pas intercepter le clavier');
    if (process.platform !== 'linux') {
      assert.equal(w.activable, visible, 'La fenêtre ne doit pouvoir prendre le focus qu’en débogage');
      if (reouverture) assert.equal(w.opacite, visible ? 1 : 0);
    }
  }
}

/**
 * Répond à la confirmation native ouverte par `agir`, sans l'afficher, et vérifie son texte.
 * Sur Mac, `page.on('dialog')` ne suffit pas : la vraie boîte s'ouvre quand même et sort la fenêtre masquée avec elle.
 */
export async function repondreConfirmation(page, reponse, texte, agir) {
  await page.evaluate((reponse) => {
    const native = window.confirm;
    window.messagesConfirmation = [];
    window.confirm = (message) => {
      window.messagesConfirmation.push(message);
      return reponse;
    };
    window.rendreConfirmation = () => {
      window.confirm = native;
      return window.messagesConfirmation;
    };
  }, reponse);
  await agir();
  const messages = await page.evaluate(() => window.rendreConfirmation());
  assert.equal(messages.length, 1, 'Une seule confirmation attendue');
  assert.match(messages[0], texte);
}

/** Ouvre Réglages → Sauvegarde et rend le bouton d'import. */
export async function allerImport(page) {
  const bouton = page.getByRole('button', { name: 'Importer un film ou un scénario IA', exact: true });
  if (!(await bouton.isVisible())) {
    await page.getByRole('button', { name: 'Réglages', exact: true }).click();
    await page.getByRole('button', { name: 'Sauvegarde', exact: true }).click();
  }
  return bouton;
}

/** Ouvre la fenêtre d'import. */
export async function ouvrirImport(page) {
  await (await allerImport(page)).click();
}

export async function nouveauProjet(page) {
  const menu = await ouvrirProjets(page);
  await menu.getByRole('button', { name: 'Nouveau projet', exact: true }).click();
  await menu.waitFor({ state: 'hidden' });
}

export async function ouvrirProjets(page) {
  const menu = page.getByRole('navigation', { name: 'Projets' });
  if (!(await menu.isVisible())) await page.getByRole('button', { name: 'Projets', exact: true }).click();
  await menu.waitFor();
  return menu;
}
