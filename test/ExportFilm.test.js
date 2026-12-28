import { mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import Deliverables from '../src/components/produce/Deliverables.svelte';
import ExportFilm from '../src/components/produce/ExportFilm.svelte';
import PublicationFilm from '../src/components/produce/PublicationFilm.svelte';
import { production } from '../src/lib/production.svelte';
import { fixture, parse } from './load';

const film = { jeton: 'j', relatif: 'Studio/film.mp4', id: 1, taille: 1, mode: 'incrustes' };
let app, target, ancien, onpublier;
beforeEach(() => {
  onpublier = vi.fn();
  ancien = { montage: window.studio.montage, telephone: window.studio.telephone };
  window.studio.montage = { gains: async () => [0], montrer: vi.fn(async () => {}) };
  window.studio.telephone = { ouvrir: vi.fn(), fermer: vi.fn(async () => {}) };
  production.pkg = parse.parsePackage(parse.mdToHtml(fixture('conforme')));
  production.state = { jobs: {} };
  production.ready = {};
  production.montageError = '';
});
afterEach(async () => {
  if (app) await unmount(app);
  Object.assign(window.studio, ancien);
  vi.restoreAllMocks();
});
async function ouvrir(rendu) {
  if (app) await unmount(app);
  target = document.createElement('div');
  app = mount(ExportFilm, { target, props: { rendu, clips: [], selected: 1, onmontage() {}, onpublier } });
  await tick();
}
const principales = () => [...target.querySelectorAll('button.bg-drama')].map((b) => b.textContent.trim());

test('une seule action principale par état : créer le MP4, puis passer à la publication, et le recréer d’abord après un échec', async () => {
  await ouvrir({ projet: 'p' });
  expect(principales()).toEqual(['Créer le MP4']);
  await ouvrir({ projet: 'p', film });
  expect(principales()).toEqual(['Passer à la publication']);
  target.querySelector('#nextStep').click();
  expect(onpublier).toHaveBeenCalledOnce();
  await ouvrir({ projet: 'p', film, erreur: 'Montage arrêté.' });
  expect(principales()).toEqual(['Recréer le MP4']);
  // L’ancien film n’est pas perdu : il se lit toujours.
  expect(target.querySelector('figure video').getAttribute('src')).toBe('/films/j');
  await ouvrir({ projet: 'p', etape: 'Assemblage', progression: 0.5 });
  expect(principales()).toEqual([]);
});

test('le vrai MP4 se lit d’un clic sur l’image et s’arrête d’un autre, avec l’instant sous le film', async () => {
  const lire = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
  const arreter = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  await ouvrir({ projet: 'p', film });
  expect(lire).not.toHaveBeenCalled();
  const image = target.querySelector('figure button');
  const video = target.querySelector('figure video');
  image.click();
  expect(lire).toHaveBeenCalledOnce();
  video.dispatchEvent(new Event('play'));
  await tick();
  expect(image.getAttribute('aria-label')).toBe('Pause');
  image.click();
  expect(arreter).toHaveBeenCalledOnce();
  const instant = target.querySelector('input[aria-label="Instant du film"]');
  instant.value = '0.5';
  instant.dispatchEvent(new Event('input', { bubbles: true }));
  expect(video.currentTime).toBe(0.5);
});

test('retirer le téléphone garde la même vidéo : la lecture ne repart pas du début', async () => {
  await ouvrir({ projet: 'p', film });
  const cadre = target.querySelector('figure');
  const video = cadre.querySelector('video');
  expect(cadre.textContent).toContain('Accueil');
  target.querySelector('[role=switch]').click();
  await tick();
  expect(cadre.textContent).not.toContain('Accueil');
  expect(cadre.querySelector('video')).toBe(video);
});

test('un film déplacé hors de ClipClap dit quoi faire, sans masquer le reste de l’export', async () => {
  await ouvrir({ projet: 'p', film });
  target.querySelector('figure video').dispatchEvent(new Event('error'));
  await tick();
  expect(target.querySelector('[role=alert]').textContent).toContain('Recréer le MP4');
  expect([...target.querySelectorAll('button')].some((b) => b.textContent.includes('Montrer le fichier'))).toBe(true);
});

test('l’export ne montre que l’export : la musique et les fichiers attendent la publication', async () => {
  for (const rendu of [{ projet: 'p' }, { projet: 'p', film }]) {
    await ouvrir(rendu);
    expect(target.textContent).not.toMatch(/Musique|Fichiers du film|montage manuel|téléphone/);
  }
});

test('la publication réunit le texte, la musique et son style, l’envoi et les fichiers, sans fenêtre', async () => {
  if (app) await unmount(app);
  target = document.createElement('div');
  production.pkg.meta = ['Musique : Revanche, scène 2 — il prouve qu’il avait raison.'];
  const props = { rendu: { projet: 'p', film }, outLabel: 'Studio/Film', onexport: vi.fn(), onminiature: vi.fn() };
  app = mount(PublicationFilm, { target, props });
  await tick();
  expect(principales()).toEqual(['Envoyer vers mon téléphone']);
  expect(target.querySelector('[aria-label="Musique proposée"]').textContent).toContain('Phonk brésilien');
  expect(target.querySelector('#tFiles')).toBeTruthy();
  // Regarder le film reste à un clic, sans le montrer deux fois.
  expect(target.querySelector('video')).toBeNull();
});

test('copier les fichiers d’un film monté ajoute les scripts de secours, sauf si la copie a échoué', async () => {
  if (app) await unmount(app);
  target = document.createElement('div');
  production.buildJobs();
  production.ready = { 'video:1': true };
  const copier = vi.spyOn(production, 'saveAll').mockResolvedValue();
  const scripts = vi.spyOn(production, 'exportMontage').mockResolvedValue();
  app = mount(Deliverables, { target, props: { filmReady: true, outLabel: 'Studio/Film', montage: true } });
  await tick();
  const bouton = [...target.querySelectorAll('button')].find((b) => b.textContent.includes('Copier les images et vidéos'));
  bouton.click();
  await vi.waitFor(() => expect(scripts).toHaveBeenCalledOnce());
  production.state.copyMissing = true;
  bouton.click();
  await vi.waitFor(() => expect(copier).toHaveBeenCalledTimes(2));
  await tick();
  expect(scripts).toHaveBeenCalledOnce();
});
