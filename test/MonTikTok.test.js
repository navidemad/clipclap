// L'écran « Mon TikTok » avec un faux bureau : ce qu'il garde, ce qu'il annonce et ce qu'il propose après un échec.
import { mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import MonTikTok from '../src/components/tiktok/MonTikTok.svelte';
import { compteTikTok } from '../src/lib/compteTikTokEtat.svelte';
import { projects } from '../src/lib/production.svelte';
import { videosTikTok } from '../src/lib/videosTikTok.svelte';

let bureau, etat, page, stockage;
const releve = { le: Date.now(), nom: 'Tino', abonnes: 9000, videos: [] };
const suivi = {
  cle: true,
  connecte: true,
  releve,
  bilan: { analyses: {}, vues30: { vues: 40000, complet: false }, taux: { valeur: 5, depuis: 0 } },
};
beforeEach(() => {
  etat = { cle: false, connecte: false };
  bureau = {
    etat: vi.fn(async () => etat),
    connecter: vi.fn(async () => (etat = suivi)),
    relever: vi.fn(async () => etat),
    annuler: vi.fn(async () => {}),
    oublier: vi.fn(async () => ({ revoque: false })),
  };
  stockage = { lire: vi.fn(async () => ({})), ecrire: vi.fn(async () => {}), retirer: vi.fn(async () => {}) };
  vi.stubGlobal('studio', { compteTikTok: bureau, stockage });
  projects.list = [];
  videosTikTok.choix = {};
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

// Le site n’était demandé qu’à la quatrième étape : le créateur sans site découvrait trop tard qu’il s’arrêtait là.
test('avant les étapes, la page dit que c’est facultatif et ce qu’il faut avoir', async () => {
  await ouvrir();
  const [avant] = texte().split('Crée ta clé, une seule fois');
  expect(avant).toContain('C’est facultatif');
  expect(avant).toMatch(/compte développeur TikTok.*l’adresse d’un site à toi/);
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
  // Les films confirmés décrivent ce compte : ils partent avec lui.
  await vi.waitFor(() => expect(stockage.retirer).toHaveBeenCalledWith('videosTikTok'));
});

describe('analyse des vidéos', () => {
  const jour = 24 * 3600_000;
  const creee = Date.now() - 3 * jour;
  const video = { id: '7', titre: 'Le garage de Tino, la suite', creee, duree: 75, vues: 900, likes: 90, commentaires: 2, partages: 1 };
  const analyse = {
    jours: 3,
    comparees: 5,
    mesures: { vues: { valeur: 900, habitude: 4000, ecart: 'bas' }, likes: { valeur: 100, habitude: 50, ecart: 'haut' } },
  };
  const film = { key: 'pkg:a', title: 'Le garage de Tino', origin: '', status: '', at: creee - jour };
  const avec = (a) => ({ ...suivi, releve: { ...releve, videos: [video] }, bilan: { ...suivi.bilan, analyses: { 7: a } } });
  const detail = async () => {
    await ouvrir();
    document.querySelector('[aria-label^="Analyse · Le garage"]').click();
    await vi.waitFor(() => expect(document.querySelector('dialog')).toBeTruthy());
    return () => document.querySelector('dialog').textContent.replace(/[\s\u00a0\u202f]+/g, ' ');
  };

  test('un film incertain se confirme en un clic, et ce choix s’enregistre', async () => {
    etat = avec(analyse);
    projects.list = [film, { ...film, key: 'draft:b', title: 'Brouillon' }];
    const dialogue = await detail();
    expect(texte()).toContain('! À confirmer');
    // Un brouillon n'a pas pu être publié.
    expect(dialogue()).not.toContain('Brouillon');
    bouton('Oui, c’est ce film').click();
    await vi.waitFor(() => expect(texte()).not.toContain('À confirmer'));
    expect(stockage.ecrire).toHaveBeenCalledWith({ videosTikTok: { 7: 'pkg:a' } });
    expect(dialogue()).toContain('Si tu écris l’épisode suivant de « Le garage de Tino », l’IA recevra ces pistes.');
  });
  test('un choix refusé par le disque ne s’affiche pas comme enregistré', async () => {
    etat = avec(analyse);
    projects.list = [film];
    stockage.ecrire.mockRejectedValueOnce(new Error('disque plein'));
    await detail();
    bouton('Oui, c’est ce film').click();
    await vi.waitFor(() => expect(stockage.ecrire).toHaveBeenCalled());
    await tick();
    expect(texte()).toContain('! À confirmer');
  });
  test('les écarts se lisent en mots et les pistes ne se donnent pas pour des causes', async () => {
    etat = avec(analyse);
    const dialogue = await detail();
    expect(texte()).toContain('↕ Contrastée');
    const cellules = [...document.querySelectorAll('dialog tbody tr')].map((l) => [...l.children].map((c) => c.textContent.trim()));
    expect(cellules[0].map((c) => c.replace(/\s/g, ' '))).toEqual(['Vues après 3 jours', '900', '4 000', '↓ En dessous']);
    expect(dialogue()).toContain('pas d’une cause prouvée');
  });
  test('sans assez de vidéos, la page dit ce qu’il manque au lieu de juger', async () => {
    etat = avec({ jours: 3, comparees: 1, mesures: {}, attente: 'videos' });
    const dialogue = await detail();
    expect(dialogue()).toContain('Il faut au moins 3 autres vidéos publiées depuis plus d’un jour. Tu en as 1.');
    expect(dialogue()).not.toContain('Pistes');
  });
});
