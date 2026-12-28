import { mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const db = vi.hoisted(() => ({ get: vi.fn(async () => undefined) }));
vi.mock('../src/lib/db', async (original) => ({ ...(await original()), ...db }));

const { default: ProjectEdit } = await import('../src/components/ProjectEdit.svelte');
const { toastState } = await import('../src/lib/feedback.svelte');
const { production, projects } = await import('../src/lib/production.svelte');
const { dossierConnu } = await import('../src/lib/suppression');

const film = { key: 'pkg:f1', title: 'La Robe Volée', origin: 'Vidéo', status: 'Film prêt', at: 0 };
let app, target, onremove, etat;
beforeEach(() => {
  etat = vi.fn(async (projet) => ({ projet, film: { relatif: 'Studio/La Robe Volée - ab12/film.mp4' } }));
  vi.stubGlobal('studio', { montage: { etat } });
  onremove = vi.fn(async () => true);
  target = document.createElement('div');
  document.body.append(target);
  app = mount(ProjectEdit, { target, props: { onremove } });
  projects.list = [film];
});
afterEach(async () => {
  await unmount(app);
  target.remove();
  projects.list = [];
  production.pkg = null;
  toastState.text = '';
  db.get.mockReset().mockResolvedValue(undefined);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
const texte = () => target.textContent.replace(/[\s\u00a0]+/g, ' ');
const bouton = (nom) => [...target.querySelectorAll('button')].find((b) => b.textContent.trim() === nom);

// C’est la seule action sans retour de l’app : le créateur doit savoir si son MP4 est à l’abri avant de cliquer.
test('supprimer un film dit ce qui part, ce qui reste et dans quel dossier', async () => {
  await app.supprimer(film);
  expect(texte()).toMatch(/Supprimé de ClipClap.*images et les vidéos gardées dans ClipClap/);
  expect(texte()).toMatch(/Reste sur ton ordinateur.*Le MP4 du film/);
  expect(texte()).toContain('Téléchargements/Studio/La Robe Volée - ab12');
  expect(onremove).not.toHaveBeenCalled();
  bouton('Supprimer').click();
  await vi.waitFor(() => expect(onremove).toHaveBeenCalledWith('pkg:f1'));
});

// Un chemin deviné enverrait chercher un MP4 là où il n’est pas.
test('sans MP4 ni copie connue, ni chemin ni promesse de MP4', async () => {
  etat.mockResolvedValue({ projet: 'f1' });
  await app.supprimer(film);
  expect(texte()).not.toContain('Dossier du film');
  expect(texte()).not.toMatch(/Reste sur ton ordinateur.*Le MP4 du film/);
  expect(texte()).toContain('déjà copiées dans le dossier du film');
});

test('le dossier vient de ce qui a été écrit, jamais du réglage actuel', () => {
  // Téléchargements : le sous-dossier fait partie du chemin du MP4.
  expect(dossierConnu('Studio/Tino/film.mp4', 'Mes films/Tino')).toBe('Téléchargements/Studio/Tino');
  // Un dossier choisi n’est pas nommé dans ce chemin : la dernière copie le nomme si c’est la même.
  expect(dossierConnu('Tino/film.mp4', 'Mes films/Tino')).toBe('Mes films/Tino');
  expect(dossierConnu('Tino/film.mp4', 'Mes films/Autre')).toBe('Tino');
  expect(dossierConnu(undefined, 'Mes films/Tino')).toBe('Mes films/Tino');
  expect(dossierConnu()).toBeUndefined();
});

test('la sauvegarde proposée ouvre le bon film et ne se dit faite qu’une fois le fichier confirmé', async () => {
  vi.spyOn(production, 'open').mockImplementation(async (id) => {
    production.pkg = { id, title: film.title, scenes: [], chars: [] };
  });
  const copie = vi.spyOn(production, 'backup').mockResolvedValue(undefined);
  await app.supprimer(film);
  bouton('Sauvegarder le projet').click();
  // Refusée sans message : annoncer une copie ferait supprimer un film sans filet.
  await vi.waitFor(() => expect(target.querySelector('[role=alert]')?.textContent).toContain('Sauvegarde impossible'));
  expect(production.open).toHaveBeenCalledWith('f1');
  expect(texte()).not.toContain('Projet sauvegardé');
  copie.mockImplementation(async () => {
    toastState.text = 'Sauvegarde créée dans le dossier du film · Film - La Robe Volée.studio';
  });
  bouton('Sauvegarder le projet').click();
  await vi.waitFor(() => expect(texte()).toContain('Projet sauvegardé dans le dossier du film'));
  expect(target.querySelector('[role=alert]')).toBeNull();
  expect(onremove).not.toHaveBeenCalled();
});

test('un projet illisible ne se dit pas sauvegardé et la fenêtre reste utilisable', async () => {
  vi.spyOn(production, 'open').mockRejectedValue(new Error('base illisible'));
  await app.supprimer(film);
  bouton('Sauvegarder le projet').click();
  await vi.waitFor(() => expect(target.querySelector('[role=alert]')?.textContent).toContain('Sauvegarde impossible'));
  expect(bouton('Supprimer').disabled).toBe(false);
});

test('pendant la sauvegarde, la suppression attend', async () => {
  production.pkg = { id: 'f1', title: film.title, scenes: [], chars: [] };
  let finir;
  vi.spyOn(production, 'backup').mockReturnValue(new Promise((ok) => (finir = ok)));
  await app.supprimer(film);
  bouton('Sauvegarder le projet').click();
  await tick();
  expect(bouton('Supprimer').disabled).toBe(true);
  target.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  expect(onremove).not.toHaveBeenCalled();
  finir();
  await vi.waitFor(() => expect(bouton('Supprimer').disabled).toBe(false));
});

test('une adaptation n’a pas de fichier .studio : la fenêtre renvoie vers la sauvegarde complète', async () => {
  await app.supprimer({ ...film, key: 'draft:d1', status: 'Adaptation' });
  expect(bouton('Sauvegarder le projet')).toBeUndefined();
  expect(texte()).toMatch(/« Tout sauvegarder »/);
  expect(etat).not.toHaveBeenCalled();
});
