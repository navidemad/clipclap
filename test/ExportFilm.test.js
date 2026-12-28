import { mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import ExportFilm from '../src/components/produce/ExportFilm.svelte';
import { production } from '../src/lib/production.svelte';
import { fixture, parse } from './load';

const film = { jeton: 'j', relatif: 'Studio/film.mp4', id: 1, taille: 1, mode: 'incrustes' };
let app, target, ancien;
beforeEach(() => {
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
  app = mount(ExportFilm, { target, props: { rendu, clips: [], outLabel: 'Studio/Film', selected: 1, onmontage() {}, onprofil() {} } });
  await tick();
}
const principales = () => [...target.querySelectorAll('button.bg-drama')].map((b) => b.textContent.trim());

test('une seule action principale par état : créer le MP4, puis l’envoyer, et le recréer d’abord après un échec', async () => {
  await ouvrir({ projet: 'p' });
  expect(principales()).toEqual(['Créer le MP4']);
  await ouvrir({ projet: 'p', film });
  expect(principales()).toEqual(['Envoyer vers mon téléphone']);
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
  expect(target.querySelector('#tPublier')).toBeTruthy();
});
