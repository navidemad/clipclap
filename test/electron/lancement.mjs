import assert from 'node:assert/strict';
import { _electron } from 'playwright';

// Seuls les essais de fermeture et de réouverture ont besoin d'une vraie transition isVisible().
export function lancerElectron({ env, reouverture = false, ...options }) {
  const mode = process.env.STUDIO_VISIBLE === '1' ? 'visible' : reouverture ? 'inactive' : 'masquee';
  return _electron.launch({
    ...options,
    // Une liaison encore en cours à la fin du test ne doit pas ouvrir un dialogue système.
    env: { ...process.env, STUDIO_FERMETURE: 'quitter', ...env, STUDIO_FENETRES_ESSAI: mode },
  });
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

/** Ouvre la fenêtre d'import. Le bouton vit sur l'écran « Nouveau projet » : depuis un film, passer d'abord par le « + ». */
export async function ouvrirImport(page) {
  const bouton = page.getByRole('button', { name: 'Importer un film ou un package', exact: true });
  if (!(await bouton.isVisible())) await page.getByRole('button', { name: 'Nouveau projet', exact: true }).click();
  await bouton.click();
}
