import { mount, tick, unmount } from 'svelte';
import { afterEach, expect, test, vi } from 'vitest';
import ImportDialog from '../src/components/ImportDialog.svelte';

const onimport = vi.fn();
let app: ReturnType<typeof mount>;

async function openImport() {
  const target = document.createElement('div');
  document.body.append(target);
  app = mount(ImportDialog, { target, props: { open: true, onimport } });
  await tick();
  const dialog = target.querySelector('dialog');
  if (!dialog) throw new Error('Modale introuvable');
  expect(dialog.open).toBe(true);
  return dialog;
}

afterEach(async () => {
  await unmount(app);
  document.body.replaceChildren();
});

test('éviter une analyse vide et compter le texte à vérifier avant import', async () => {
  const dialog = await openImport();
  const input = dialog.querySelector('textarea');
  if (!input) throw new Error('Champ introuvable');
  const analyze = Array.from(dialog.querySelectorAll('button')).find((b) => b.textContent?.includes('Analyser le texte'));
  if (!analyze) throw new Error('Bouton introuvable');
  expect(analyze.disabled).toBe(true);
  for (const text of ['  \n ', 'Une scène', '']) {
    input.value = text;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await tick();
    expect(analyze.disabled).toBe(!text.trim());
    expect(dialog.textContent).toContain(`${text.length} caractères`);
  }
});

test.each(['Fermer', 'Échap'])('fermer par %s abandonne la saisie sans importer', async (method) => {
  const dialog = await openImport();
  dialog.querySelector('textarea')?.click();
  expect(dialog.open).toBe(true);
  if (method === 'Fermer')
    Array.from(dialog.querySelectorAll('button'))
      .find((b) => b.textContent?.trim() === 'Fermer')
      ?.click();
  // Le dialogue natif reçoit cancel à la touche Échap. Chromium teste aussi la touche elle-même.
  if (method === 'Échap') dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
  await tick();
  expect(dialog.open).toBe(false);
  expect(onimport).not.toHaveBeenCalled();
});

// Le navigateur ferme lui-même la fenêtre au clic à côté, par le même `cancel` qu’Échap : le parcours Electron joue le vrai clic.
test('toute fenêtre accepte le clic à côté, dont l’import', async () => {
  expect((await openImport()).getAttribute('closedby')).toBe('any');
});

test('une sauvegarde complète déposée dans l’import rejoint la vérification du Studio sans créer de film', async () => {
  const target = document.createElement('div');
  document.body.append(target);
  const onstudio = vi.fn().mockResolvedValue(undefined);
  app = mount(ImportDialog, { target, props: { open: true, onimport, onstudio } });
  await tick();
  const file = new File(['archive'], 'Sauvegarde.STUDIO-LOCAL');
  const drop = Object.assign(new Event('drop', { cancelable: true, bubbles: true }), { dataTransfer: { files: [file] } });
  target.querySelector('textarea')?.dispatchEvent(drop);
  await tick();
  expect(onstudio).toHaveBeenCalledExactlyOnceWith(file);
  expect(target.querySelector('dialog')?.open).toBe(false);
  expect(onimport).not.toHaveBeenCalled();
});
