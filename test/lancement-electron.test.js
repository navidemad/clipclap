// @vitest-environment node
import { expect, test, vi } from 'vitest';
import { attendreStudio } from './electron/lancement.mjs';

test('si la page ne démarre pas, libérer le profil Windows et signaler la cause sans attendre la fin du job', async () => {
  const cause = new Error('Délai de démarrage dépassé');
  const page = {
    on: vi.fn(),
    getByRole: () => ({
      waitFor: async () => {
        throw cause;
      },
    }),
    locator: () => ({ innerText: async () => 'Initialisation' }),
  };
  page.url = () => 'studio://app/studio.html';
  const app = { firstWindow: async () => page, windows: () => [page], close: vi.fn() };
  await expect(attendreStudio(app, 'liaison')).rejects.toMatchObject({ cause, message: expect.stringContaining('Initialisation') });
  expect(app.close).toHaveBeenCalledOnce();
});

// Avec une vidéo payée en attente, l’atelier caché s’ouvre parfois avant le studio, puis se referme.
test('au redémarrage, la fenêtre rendue est celle du studio, même si l’atelier s’est ouvert avant', async () => {
  const fenetre = (nom) => ({
    url: () => `studio://app/${nom}.html`,
    on: () => {},
    getByRole: () => ({ waitFor: async () => {} }),
  });
  const [atelier, studio] = [fenetre('atelier'), fenetre('studio')];
  const app = { firstWindow: async () => atelier, windows: () => [atelier, studio], close: vi.fn() };
  expect((await attendreStudio(app, 'tino')).page).toBe(studio);
  expect(app.close).not.toHaveBeenCalled();
});
