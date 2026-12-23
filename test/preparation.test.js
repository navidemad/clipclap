import { mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const bureau = vi.hoisted(() => ({ disponible: true, prets: true, outils: { etat: 'prets' }, instructions: {}, connecter: vi.fn() }));
vi.mock('../src/lib/bureau.svelte', () => ({ desktop: bureau }));

const { besoinsDuFilm } = await import('../src/lib/accounts');
const { preparation } = await import('../src/lib/preparation.svelte');
const { production } = await import('../src/lib/production.svelte');
const { DEF, settings } = await import('../src/lib/settings.svelte');
const { preferences } = await import('../src/lib/studioArchive');
const { default: CreateView } = await import('../src/components/CreateView.svelte');

let disque;
const inconnus = { gpt: 'unknown', grok: 'unknown', claude: 'unknown', wan: 'unknown', magi: 'unknown' };
/** Rejoue un démarrage : la mémoire repart de zéro, seul le disque reste. */
async function redemarrer() {
  Object.assign(production.conn, inconnus);
  await preparation.charger();
}
beforeEach(async () => {
  disque = {};
  vi.stubGlobal('studio', {
    stockage: {
      lire: async (cle) => (cle in disque ? { [cle]: disque[cle] } : {}),
      ecrire: async (o) => void Object.assign(disque, structuredClone(o)),
    },
  });
  Object.assign(settings, DEF, { writer: 'claude' });
  production.outDir = null;
  bureau.disponible = true;
  await redemarrer();
});
afterEach(() => vi.unstubAllGlobals());

test('seuls les services utiles au film sont exigés : un compte inutile ne doit pas retenir le créateur', () => {
  const sites = (...choix) => besoinsDuFilm(...choix).map((b) => b.site);
  expect(sites('claude', 'grok')).toEqual(['claude', 'gpt', 'grok']);
  // ChatGPT écrit et dessine : un seul compte à relier, pas deux lignes identiques.
  expect(sites('chatgpt', 'grok')).toEqual(['gpt', 'grok']);
  expect(sites('chatgpt', 'wan')).toEqual(['gpt', 'wan']);
});

test('un compte vérifié le reste au lancement suivant, un compte refusé redevient à relier', async () => {
  expect(preparation.reste).toEqual(['Claude', 'ChatGPT', 'Grok']);
  Object.assign(production.conn, { claude: 'ok', gpt: 'ok', grok: 'ok' });
  preparation.retenir(production.conn);
  expect(preparation.requise).toBe(false);
  await redemarrer();
  expect(preparation.requise).toBe(false);
  // Grok se déconnecte pendant un film : le prochain démarrage doit le dire avant un nouveau projet.
  production.conn.grok = 'bad';
  preparation.retenir(production.conn);
  await redemarrer();
  expect(preparation.reste).toEqual(['Grok']);
});

test('les comptes vérifiés ne suivent pas une sauvegarde : sur un autre ordinateur, ils ne sont pas connectés', () => {
  expect(preferences).not.toContain('comptes');
});

test('un dossier restauré sans autorisation bloque l’export : il se règle avant le premier film', () => {
  Object.assign(production.conn, { claude: 'ok', gpt: 'ok', grok: 'ok' });
  production.outDir = { name: 'Mes films', id: '' };
  expect(preparation.reste).toEqual(['dossier des films']);
  production.outDir = { name: 'Mes films', id: 'a1' };
  expect(preparation.requise).toBe(false);
});

test('effacer la clé Higgsfield remet Happy Wan parmi les réglages à compléter', async () => {
  settings.moteurVideo = 'wan';
  Object.assign(production.conn, { claude: 'ok', gpt: 'ok', wan: 'ok' });
  preparation.retenir(production.conn);
  preparation.oublier('wan', 'magi');
  expect(preparation.reste).toEqual(['Happy Wan']);
  await redemarrer();
  expect(preparation.reste).toEqual(['Happy Wan']);
});

test('hors de l’app de bureau, rien ne peut être relié : l’accueil ne le demande pas', () => {
  bureau.disponible = false;
  expect(preparation.requise).toBe(false);
});

test('la préparation précède le choix de la vidéo, et la reporter laisse un rappel sans bloquer', async () => {
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(CreateView, { target, props: { ondone: vi.fn(), onimport: vi.fn() } });
  const button = (texte) => [...target.querySelectorAll('button')].find((b) => b.textContent.trim() === texte);
  try {
    await tick();
    expect(target.querySelector('#tPreparation')).toBeTruthy();
    expect(target.querySelector('#cUrl')).toBeNull();
    // Restaurer un film sur un nouvel ordinateur ne demande aucun compte.
    expect(button('Importer un film ou un scénario IA')).toBeTruthy();
    button('Continuer sans tout connecter').click();
    await tick();
    expect(target.querySelector('#cUrl')).toBeTruthy();
    expect(target.textContent).toContain('Claude, ChatGPT, Grok');
    await redemarrer();
    expect(preparation.plusTard).toBe(true);
    button('Terminer la préparation').click();
    await tick();
    expect(target.querySelector('#tPreparation')).toBeTruthy();
  } finally {
    await unmount(app);
    target.remove();
  }
});
