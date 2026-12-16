import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, expect, test, vi } from 'vitest';

const ouverture = vi.hoisted(() => ({ promesse: new Promise(() => {}) }));
vi.mock('../src/lib/db', async (original) => ({ ...(await original()), openDB: () => ouverture.promesse }));

const { default: App } = await import('../src/components/App.svelte');

let app;
afterEach(() => {
  if (app) unmount(app);
  app = undefined;
  document.body.replaceChildren();
});

// Tant que les projets s'ouvrent, la fenêtre montre déjà la forme du studio plutôt qu'un fond vide.
// Les blocs restent muets pour un lecteur d'écran : seul le message d'ouverture est annoncé.
test("pendant l'ouverture des projets, le studio montre son gabarit et annonce l'ouverture", async () => {
  ouverture.promesse = new Promise(() => {});
  app = mount(App, { target: document.body });
  flushSync();
  await tick();
  const gabarits = document.querySelectorAll('.skeleton');
  expect(gabarits.length).toBeGreaterThan(10);
  for (const g of gabarits) expect(g.closest('[aria-hidden="true"]')).toBeTruthy();
  expect(document.querySelector('[role="status"]').textContent).toBe('Ouverture des projets…');
  expect(document.querySelector('aside')).toBeNull();
});

// Un gabarit qui resterait après un échec laisserait croire que le chargement continue.
test("si les projets ne s'ouvrent pas, le gabarit laisse la place à l'erreur", async () => {
  ouverture.promesse = Promise.reject(new Error('base illisible'));
  app = mount(App, { target: document.body });
  await vi.waitFor(() => expect(document.body.textContent).toContain('base illisible'));
  expect(document.querySelectorAll('.skeleton')).toHaveLength(0);
});
