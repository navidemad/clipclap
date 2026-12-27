import { mount, tick, unmount } from 'svelte';
import { describe, expect, test } from 'vitest';
import MediaProgress from '../src/components/MediaProgress.svelte';
import { attente, estimerLot, mediaTitle } from '../src/lib/mediaProgress';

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

describe('temps restant d’un lot', () => {
  const minute = 60_000;
  const lot = { recus: 1, ecoules: [minute], aVenir: 7, mesure: 4 * minute, video: true };
  test('sans fichier reçu, l’app annonce quand elle saura au lieu d’inventer une durée', () => {
    expect(estimerLot({ ...lot, recus: 0, mesure: undefined }).texte).toMatch(/première estimation après la première vidéo/);
    expect(estimerLot({ ...lot, recus: 0, mesure: undefined, video: false }).texte).toMatch(/première image/);
    // Une vidéo seule n’aura pas de « première » avant elle.
    expect(estimerLot({ recus: 0, ecoules: [minute], aVenir: 0, video: true }).texte).toBe('');
  });
  test('la durée compte ce qui tourne puis ce qui attend, et plusieurs vidéos à la fois finissent plus tôt', () => {
    // 3 min pour celle en cours, 7 × 4 min ensuite : 31 min, arrondies à cinq minutes près.
    expect(estimerLot(lot).texte).toBe('Environ 30 min restantes');
    expect(estimerLot({ ...lot, ecoules: [minute, minute, minute], aVenir: 5 }).texte).toBe('Environ 11 min restantes');
    expect(estimerLot({ ...lot, aVenir: 30 }).texte).toBe('Environ 2 h 5 restantes');
  });
  test('une vidéo plus lente que d’habitude n’affiche ni temps négatif ni lot terminé', () => {
    const tard = estimerLot({ recus: 8, ecoules: [9 * minute], aVenir: 0, mesure: 4 * minute, video: true });
    expect(tard.texte).toMatch(/plus long que d’habitude/);
    expect(tard.part).toBeLessThan(1);
    expect(estimerLot({ recus: 9, ecoules: [], aVenir: 0, mesure: minute, video: true })).toBeUndefined();
  });
});
