import { mount, tick, unmount } from 'svelte';
import { expect, test } from 'vitest';
import MediaProgress from '../src/components/MediaProgress.svelte';
import { attente, mediaTitle } from '../src/lib/mediaProgress';

test('le numéro désigne le fichier du film même si la génération reprend en milieu de liste', () => {
  const jobs = [
    { group: 'char', kind: 'image', id: 'a', name: 'Lou' },
    { group: 'char', kind: 'image', id: 'b', name: 'Léa' },
    { group: 'scene', kind: 'image', n: 1 },
    { group: 'scene', kind: 'video', n: 1 },
    { group: 'scene', kind: 'image', n: 2 },
    { group: 'mini', kind: 'image' },
  ];
  expect(mediaTitle(jobs[1], jobs)).toBe('Planche 2 sur 2 · Léa');
  expect(mediaTitle(jobs[4], jobs)).toBe('Scène 2 sur 2 · Image de départ');
  expect(mediaTitle(jobs[5], jobs)).toContain('Miniature');
  expect(mediaTitle(jobs[4], jobs.slice(3))).toBe('Scène 2 · Image de départ');
});

test('l’étape et les références sont annoncées sans relire le chronomètre chaque seconde', async () => {
  const target = document.createElement('div');
  const live = { title: 'Vidéo', since: Date.now() - 65000, stage: 'Réception de la vidéo', references: 1 };
  const app = mount(MediaProgress, { target, props: { live } });
  try {
    const status = target.querySelector('[aria-live="polite"]');
    expect(status.textContent.trim()).toBe('');
    await tick();
    expect(status.textContent).toContain('Réception de la vidéo');
    expect(status.textContent).toMatch(/1 référence(?!s)/);
    expect(target.textContent).toContain('1 min 05 s');
    expect(status.textContent).not.toContain('1 min');
  } finally {
    await unmount(app);
  }
});

test('le délai d’abandon ne passe jamais pour une durée prévue', () => {
  const minute = 60_000;
  const wan = { since: 0, habituel: 4 * minute, limite: 15 * minute };
  // Lire « 15 min » pendant une attente normale ferait croire que la vidéo prendra 15 min.
  expect(attente(wan, minute)).toBe('Environ 4 min d’habitude');
  expect(attente(wan, 7 * minute)).toBe('Plus long que d’habitude. ClipClap attend jusqu’à 15 min');
  // Sans mesure pour ce service, ne rien inventer.
  expect(attente({ since: 0, limite: 15 * minute }, minute)).toBe('ClipClap attend jusqu’à 15 min');
  // Avant l’envoi et pendant la réception, il n’y a pas d’attente à annoncer.
  expect(attente({ since: 0, habituel: minute }, minute)).toBe('');
});
