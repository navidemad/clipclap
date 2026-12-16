import { mount, unmount } from 'svelte';
import { expect, test } from 'vitest';
import StatusBadge from '../src/components/ui/StatusBadge.svelte';

test.each([
  ['ready', 'Prête'],
  ['running', 'En cours'],
  ['to_recover', 'À récupérer'],
  ['error', 'Échec'],
  ['blocked', 'Bloquée'],
  ['pending', 'À faire'],
  ['missing', 'Absente'],
] as const)('%s reste identifiable sans couleur grâce au mot et au pictogramme', async (status, word) => {
  const target = document.createElement('div');
  const app = mount(StatusBadge, { target, props: { status } });
  expect(target.textContent.trim()).toBe(word);
  const icon = target.querySelector('svg');
  expect(icon).toBeTruthy();
  expect(icon?.classList.contains('animate-spin')).toBe(status === 'running');
  await unmount(app);
});
