// L'écran « Mon TikTok » avec un faux bureau : ce qu'il garde, ce qu'il annonce et ce qu'il propose après un échec.
import { mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import MonTikTok from '../src/components/tiktok/MonTikTok.svelte';
import { compteTikTok } from '../src/lib/compteTikTokEtat.svelte';

let bureau, etat, page;
const releve = { le: Date.now(), nom: 'Tino', abonnes: 9000, videos: [] };
const suivi = { cle: true, connecte: true, releve, bilan: { vues30: { vues: 40000, complet: false }, taux: { valeur: 5, depuis: 0 } } };
beforeEach(() => {
  etat = { cle: false, connecte: false };
  bureau = {
    etat: vi.fn(async () => etat),
    connecter: vi.fn(async () => (etat = suivi)),
    relever: vi.fn(async () => etat),
    annuler: vi.fn(async () => {}),
    oublier: vi.fn(async () => ({ revoque: false })),
  };
  vi.stubGlobal('studio', { compteTikTok: bureau });
  // L'état survit à l'écran : chaque essai repart d'un lancement neuf.
  Object.assign(compteTikTok, { etat: undefined, occupe: undefined, erreur: '', message: '' });
});
afterEach(() => {
  if (page) unmount(page);
  page = undefined;
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});
const ouvrir = async () => {
  page = mount(MonTikTok, { target: document.body });
  await vi.waitFor(() => expect(document.querySelector('h2')).toBeTruthy());
};
const texte = () => document.body.textContent.replace(/[\s\u00a0\u202f]+/g, ' ');
const bouton = (nom) => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === nom);
async function coller() {
  const [cle, secret] = document.querySelectorAll('input');
  for (const [champ, valeur] of [
    [cle, ' sbawclef '],
    [secret, 'LeSecret '],
  ]) {
    champ.value = valeur;
    champ.dispatchEvent(new Event('input', { bubbles: true }));
  }
  await tick();
  document.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
}

test('une fois le compte relié, le secret quitte la page et le suivi le remplace', async () => {
  await ouvrir();
  await coller();
  // Un copier-coller emporte souvent une espace : elle ferait refuser une clé valable.
  expect(bureau.connecter).toHaveBeenCalledWith('sbawclef', 'LeSecret');
  await vi.waitFor(() => expect(texte()).toContain('Tino'));
  expect(document.querySelectorAll('input')).toHaveLength(0);
  expect(document.body.innerHTML).not.toContain('LeSecret');
});

test('un total incomplet se lit comme un minimum, et le reste comme un maximum', async () => {
  etat = suivi;
  await ouvrir();
  // Sans ces mots, le créateur croirait qu'il lui manque vraiment 60 000 vues.
  expect(texte()).toContain('Au moins 40 000 sur 100 000');
  expect(texte()).toContain('Il en manque au plus 60 000.');
  expect(texte()).toContain('environ 200 000 vues pour 10 000 abonnés');
});

test('une clé refusée laisse les champs remplis et dit quoi faire', async () => {
  bureau.connecter.mockRejectedValueOnce(
    new Error("Error invoking remote method 'studio:compteTikTok:connecter': Error: TikTok refuse cette clé. Recopie-la."),
  );
  await ouvrir();
  await coller();
  await vi.waitFor(() => expect(document.querySelector('[role=alert]')?.textContent).toContain('TikTok refuse cette clé. Recopie-la.'));
  expect(texte()).not.toContain('invoking');
  expect(document.querySelectorAll('input')[1].value).toBe('LeSecret ');
});

test('annuler n’est pas une erreur', async () => {
  let refuser;
  bureau.connecter.mockReturnValueOnce(new Promise((_, non) => (refuser = non)));
  bureau.annuler.mockImplementation(async () => refuser(new Error('Connexion annulée.')));
  await ouvrir();
  await coller();
  await vi.waitFor(() => expect(bouton('Annuler')).toBeTruthy());
  bouton('Annuler').click();
  await vi.waitFor(() => expect(bouton('Annuler')).toBeFalsy());
  expect(document.querySelector('[role=alert]')).toBeNull();
});

test('l’écran relit un compte dont le relevé a plus d’une heure, pas un relevé frais', async () => {
  etat = suivi;
  await ouvrir();
  expect(bureau.relever).not.toHaveBeenCalled();
  unmount(page);
  etat = { ...suivi, releve: { ...releve, le: Date.now() - 2 * 3600_000 } };
  await ouvrir();
  await vi.waitFor(() => expect(bureau.relever).toHaveBeenCalledOnce());
});

test('un accès retiré garde les relevés et se rétablit sans recoller la clé', async () => {
  etat = { ...suivi, connecte: false };
  await ouvrir();
  expect(texte()).toContain('Tino');
  // Relire un compte sans accès ne donnerait qu'une erreur de plus.
  expect(bureau.relever).not.toHaveBeenCalled();
  bouton('Reconnecter mon compte').click();
  await vi.waitFor(() => expect(bureau.connecter).toHaveBeenCalledWith(undefined, undefined));
});

test('déconnecter sans confirmation de TikTok dit où retirer l’accès', async () => {
  etat = suivi;
  vi.stubGlobal('confirm', () => true);
  await ouvrir();
  bouton('Déconnecter mon compte').click();
  await vi.waitFor(() => expect(texte()).toContain('Retire aussi l’accès de ton app dans les réglages de sécurité de TikTok.'));
  expect(texte()).not.toContain('Tino');
});
