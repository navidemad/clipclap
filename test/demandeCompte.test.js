import { mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const bureau = vi.hoisted(() => ({ disponible: true, prets: true, outils: { etat: 'prets' }, instructions: {}, attentes: [] }));
const acp = vi.hoisted(() => vi.fn());
vi.mock('../src/lib/acp', async (original) => ({ ...(await original()), acp }));
vi.mock('../src/lib/bureau.svelte', () => ({ desktop: bureau }));

const { ErreurService } = await import('../src/lib/erreurs');
const { draft } = await import('../src/lib/draft.svelte');
const { production } = await import('../src/lib/production.svelte');
const { preparation } = await import('../src/lib/preparation.svelte');
const { DEF, settings } = await import('../src/lib/settings.svelte');
const { default: EtapeDemande } = await import('../src/components/create/EtapeDemande.svelte');

let app;
let target;
const texte = () => target.textContent;
async function ouvrir(d = { transcript: 'Une clé' }) {
  Object.assign(draft.d, d);
  target = document.createElement('div');
  document.body.append(target);
  app = mount(EtapeDemande, { target, props: { chat: false, writer: 'Claude', writingStatus: '', onmodifier: vi.fn() } });
  await tick();
}
beforeEach(() => {
  vi.stubGlobal('studio', { stockage: { lire: async () => ({}), ecrire: async () => {} } });
  Object.assign(settings, DEF, { writer: 'claude' });
  Object.assign(bureau, { disponible: true, prets: true });
  Object.assign(production.conn, { claude: 'unknown', gpt: 'unknown' });
  preparation.oublier('claude');
  acp.mockReset().mockResolvedValue({});
  draft.reset();
});
afterEach(async () => {
  await unmount(app);
  target.remove();
  draft.reset();
  vi.unstubAllGlobals();
});

// « Vérifie-le avant ta première demande », juste sous le bouton d’envoi, laissait le créateur deviner quoi faire d’abord.
test('ouvrir la demande vérifie le compte d’écriture une seule fois, puis se tait s’il est prêt', async () => {
  await ouvrir();
  expect(acp).toHaveBeenCalledExactlyOnceWith('claude', { check: true }, expect.anything());
  await vi.waitFor(() => expect(production.conn.claude).toBe('ok'));
  await tick();
  expect(texte()).not.toMatch(/Écriture \(Claude\)/);
  // Un nouveau rendu, un choix changé : rien ne repart.
  draft.d.reinvent = true;
  await tick();
  expect(acp).toHaveBeenCalledOnce();
});

test('un compte refusé le dit avant l’envoi, sans relancer la vérification en boucle', async () => {
  acp.mockRejectedValue(new ErreurService('Connexion requise', 'connexion'));
  await ouvrir();
  await vi.waitFor(() => expect(production.conn.claude).toBe('bad'));
  await tick();
  expect(texte()).toMatch(/Écriture \(Claude\)/);
  expect(acp).toHaveBeenCalledOnce();
});

// Le bloc disparaît sous le doigt : sans relais, le clavier repartait du haut de la page.
test('vérifier soi-même un compte refusé rend le clavier au bouton d’envoi', async () => {
  acp.mockRejectedValueOnce(new ErreurService('Connexion requise', 'connexion'));
  await ouvrir();
  await vi.waitFor(() => expect(production.conn.claude).toBe('bad'));
  await tick();
  const verifier = [...target.querySelectorAll('button')].find((b) => b.textContent.includes('Vérifier Claude'));
  verifier.focus();
  verifier.click();
  await vi.waitFor(() => expect(document.activeElement.id).toBe('askAdaptation'));
  expect(texte()).not.toMatch(/Écriture \(Claude\)/);
});

test('un compte déjà vérifié sur ce poste reste muet pendant le contrôle, et rien ne part sans source ni outils', async () => {
  Object.assign(production.conn, { claude: 'ok' });
  preparation.retenir(production.conn);
  production.conn.claude = 'unknown';
  bureau.prets = false;
  await ouvrir();
  expect(texte()).not.toMatch(/Écriture \(Claude\)/);
  expect(acp).not.toHaveBeenCalled();
  await unmount(app);
  target.remove();
  bureau.prets = true;
  await ouvrir({ transcript: '' });
  expect(acp).not.toHaveBeenCalled();
});
