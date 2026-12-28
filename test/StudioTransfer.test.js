import { mount, unmount } from 'svelte';
import { afterEach, expect, test, vi } from 'vitest';
import StudioTransfer from '../src/components/StudioTransfer.svelte';
import { preferences } from '../src/lib/studioArchive';

let app;
afterEach(() => unmount(app));

// « Tout sauvegarder » laissait croire que les MP4 et les clés suivaient : on l’apprenait sur l’autre ordinateur.
test('« Tout sauvegarder » dit ce qui est inclus et ce qu’il faut garder à part', () => {
  const target = document.createElement('div');
  app = mount(StudioTransfer, { target, props: { onfilm: vi.fn(), onimport: vi.fn() } });
  const liste = (nom) => {
    const titre = [...target.querySelectorAll('h3')].find((h) => h.textContent.trim() === nom);
    return target.querySelector(`ul[aria-labelledby="${titre.id}"]`).textContent;
  };
  expect(liste('Inclus')).toMatch(/films.*adaptations.*réglages.*musiques/);
  expect(liste('À garder à part')).toMatch(/MP4 déjà exportés.*Higgsfield et TikTok.*\.radar.*comptes IA/);
  // La liste suit ce que l’archive prend : une préférence ajoutée ici demande de la relire.
  expect(preferences).toEqual(['settings', 'cal_gpt', 'cal_grok', 'cal_claude', 'musiques']);
});
