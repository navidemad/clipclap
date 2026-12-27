import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, expect, test, vi } from 'vitest';

const ouverture = vi.hoisted(() => ({ promesse: new Promise(() => {}) }));
vi.mock('../src/lib/db', async (original) => ({
  ...(await original()),
  openDB: () => ouverture.promesse,
  get: async () => undefined,
  keys: async () => [],
}));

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

// Le créateur doit pouvoir repartir seul : redémarrer n'a jamais réparé un fichier abîmé.
test('un fichier de projets abîmé propose la copie datée, puis rouvre le studio après restauration', async () => {
  let copie = new Date(2026, 11, 26, 14, 5).getTime();
  const restaurer = vi.fn(async () => {
    copie = null;
    ouverture.promesse = new Promise(() => {});
  });
  ouverture.promesse = Promise.reject(new Error('abîmé'));
  window.studio.projets = { secours: async () => copie, restaurer };
  try {
    app = mount(App, { target: document.body });
    const bouton = await vi.waitFor(() => {
      const b = [...document.querySelectorAll('button')].find((x) => x.textContent.includes('Restaurer cette copie'));
      expect(b).toBeTruthy();
      return b;
    });
    expect(document.body.textContent).toContain('26 décembre 2026 à 14:05');
    expect(restaurer).not.toHaveBeenCalled();
    bouton.click();
    await vi.waitFor(() => expect(restaurer).toHaveBeenCalledOnce());
    await vi.waitFor(() => expect(document.querySelector('[role="status"]').textContent).toBe('Ouverture des projets…'));
    expect(document.body.textContent).not.toContain('Tes projets ne s’ouvrent plus');
  } finally {
    delete window.studio.projets;
  }
});

// L’écran montrait le brouillon au travail à la place de celui demandé, sans rien dire.
test('ouvrir un autre brouillon pendant une tâche l’explique au lieu de montrer le mauvais projet', async () => {
  const { draft } = await import('../src/lib/draft.svelte');
  const { issue } = await import('../src/lib/feedback.svelte');
  const { projects } = await import('../src/lib/production.svelte');
  const projet = (id) => ({ key: `draft:${id}`, title: `Projet ${id}`, status: 'Source', at: 1 });
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('')),
  );
  ouverture.promesse = Promise.resolve();
  app = mount(App, { target: document.body });
  await vi.waitFor(() => expect(document.body.textContent).toContain('Quelle vidéo veux-tu adapter'));
  projects.list = [projet('a'), projet('b')];
  draft.d.id = 'a';
  draft.busy = true;
  const open = vi.spyOn(draft, 'open').mockResolvedValue();
  // happy-dom ne connaît pas les popovers.
  HTMLElement.prototype.hidePopover = () => {};
  try {
    await tick();
    const ouvrir = (id) => [...document.querySelectorAll('[data-project]')].find((b) => b.textContent.includes(`Projet ${id}`)).click();
    ouvrir('b');
    await tick();
    expect(open).not.toHaveBeenCalled();
    expect(issue.text).toContain('Termine l’opération en cours');
    ouvrir('a');
    expect(open).toHaveBeenCalledWith('a');
  } finally {
    open.mockRestore();
    delete HTMLElement.prototype.hidePopover;
    vi.unstubAllGlobals();
    draft.busy = false;
    draft.reset();
    projects.list = [];
  }
});
