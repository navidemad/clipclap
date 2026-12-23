import { mount, unmount } from 'svelte';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { API_HIGGSFIELD, Higgsfield } from '../desktop/src/higgsfield.ts';
import CleHiggsfield from '../src/components/CleHiggsfield.svelte';
import { preferences } from '../src/lib/studioArchive';

let donnees;
let appels;
let reponse;
const stockage = {
  lire: (cle) => (cle in donnees ? { [cle]: donnees[cle] } : {}),
  ecrire: async (o) => void Object.assign(donnees, o),
  retirer: async (cle) => void delete donnees[cle],
};
// Un coffre réversible mais illisible à l'œil : la clé en clair ne doit apparaître nulle part.
const coffre = {
  encryptStringAsync: async (t) => Buffer.from([...t].reverse().join('')),
  decryptStringAsync: async (b) => ({ result: [...b.toString()].reverse().join('') }),
};
const service = () => new Higgsfield(stockage, coffre);

beforeEach(() => {
  donnees = {};
  appels = [];
  reponse = () => Response.json({ usd: '0.48' });
  vi.stubGlobal('fetch', async (url, options) => {
    appels.push([url, options]);
    return reponse();
  });
});
afterEach(() => vi.unstubAllGlobals());

test('vérifier une clé demande un prix, jamais une génération facturée', async () => {
  await service().enregistrer('identifiant', 'secret');
  expect(appels).toHaveLength(1);
  const [url, options] = appels[0];
  expect(url).toBe(`${API_HIGGSFIELD}/estimate/sand/magi-2/text-to-video`);
  expect(options.headers.authorization).toBe('Key identifiant:secret');
  // Suivre une redirection donnerait la clé à un autre serveur.
  expect(options.redirect).toBe('error');
});

test('la clé est chiffrée et absente des sauvegardes portables', async () => {
  await service().enregistrer('identifiant', 'secret');
  expect(service().etat()).toEqual({ cle: true });
  expect(JSON.stringify(donnees)).not.toContain('secret');
  expect(Buffer.from(donnees.accesHiggsfield, 'base64').toString()).not.toContain('secret');
  for (const cle of Object.keys(donnees)) expect(preferences).not.toContain(cle);
  await service().oublier();
  expect(service().etat()).toEqual({ cle: false });
});

test('une clé refusée garde l’ancienne et dit quoi faire, sans recopier la réponse du serveur', async () => {
  await service().enregistrer('ancienne', 'secret');
  const avant = structuredClone(donnees);
  for (const [statut, message] of [
    [401, /Vérifie l’identifiant et le secret/],
    [403, /du crédit/],
    [404, /n’est pas ouvert à ce compte/],
    [503, /indisponible/],
  ]) {
    reponse = () => Response.json({ detail: 'texte interne' }, { status: statut });
    const erreur = await service()
      .enregistrer('nouvelle', 'secret')
      .catch((e) => e.message);
    expect(erreur).toMatch(message);
    expect(erreur).not.toContain('texte interne');
  }
  reponse = () => Promise.reject(new Error('nouvelle:secret'));
  await expect(service().enregistrer('nouvelle', 'secret')).rejects.toThrow(/^Higgsfield ne répond pas/);
  expect(donnees).toEqual(avant);
});

test('la clé copiée en un seul morceau est acceptée, quelle que soit la case', async () => {
  for (const [id, secret] of [
    ['identifiant', 'identifiant:secret'],
    ['identifiant:secret', 'secret'],
    ['identifiant:secret', 'identifiant:secret'],
  ]) {
    await service().enregistrer(id, secret);
    expect(appels.at(-1)[1].headers.authorization).toBe('Key identifiant:secret');
  }
});

test('une clé mal collée est refusée avant tout appel', async () => {
  for (const [id, secret] of [
    ['', 'secret'],
    ['a:b', 'secret'],
    // Deux clés différentes : en choisir une à la place de l’utilisateur enregistrerait la mauvaise.
    ['id', 'autre:secret'],
    ['id', 'id'],
    ['id', 'id:'],
    ['id', 'id:sec:ret'],
    ['id', 'sec ret'],
    ['id', 'secret\r\nx: y'],
    [undefined, {}],
  ])
    await expect(service().enregistrer(id, secret)).rejects.toThrow(/sans espace/);
  expect(appels).toEqual([]);
});

test('un prix illisible n’est jamais affiché comme gratuit', async () => {
  await service().enregistrer('identifiant', 'secret');
  expect(await service().estimer(6)).toBe(0.48);
  for (const usd of [undefined, '', 'abc', null, '-1']) {
    reponse = () => Response.json({ usd });
    await expect(service().estimer(6)).rejects.toThrow(/Prix Higgsfield illisible/);
  }
  for (const duree of [3, 31, 6.5, '6']) await expect(service().estimer(duree)).rejects.toThrow(/4 à 30 secondes/);
});

test('sans clé, ou avec une clé d’un autre ordinateur, rien ne part', async () => {
  await expect(service().estimer(6)).rejects.toThrow(/Ajoute ta clé/);
  donnees.accesHiggsfield = 'AAAA';
  const casse = { ...coffre, decryptStringAsync: async () => Promise.reject(new Error('trousseau')) };
  await expect(new Higgsfield(stockage, casse).estimer(6)).rejects.toThrow(/Colle-la de nouveau/);
  expect(appels).toEqual([]);
});

test('l’écran vide les champs après l’enregistrement et ne réaffiche jamais la clé', async () => {
  const pont = {
    etat: async () => ({ cle: false }),
    enregistrer: vi.fn().mockRejectedValueOnce(new Error("Error invoking remote method 'x': Error: Clé refusée")).mockResolvedValue(),
    oublier: vi.fn(async () => {}),
    estimer: vi.fn(),
  };
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(CleHiggsfield, { target, props: { service: pont } });
  const bouton = (texte) => [...target.querySelectorAll('button')].find((b) => b.textContent.includes(texte));
  try {
    await vi.waitFor(() => expect(target.querySelectorAll('input')).toHaveLength(2));
    const [id, secret] = target.querySelectorAll('input');
    expect(secret.type).toBe('password');
    expect(bouton('Vérifier et enregistrer').disabled).toBe(true);
    for (const [champ, valeur] of [
      [id, ' mon-id '],
      [secret, 'mon-secret'],
    ]) {
      champ.value = valeur;
      champ.dispatchEvent(new Event('input', { bubbles: true }));
    }
    await vi.waitFor(() => expect(bouton('Vérifier et enregistrer').disabled).toBe(false));
    const envoyer = () => target.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    envoyer();
    // Après un refus, la saisie reste à corriger au lieu d'être à recopier.
    await vi.waitFor(() => expect(target.querySelector('[role=alert]').textContent).toBe('Clé refusée'));
    expect(secret.value).toBe('mon-secret');
    envoyer();
    await vi.waitFor(() => expect(target.textContent).toContain('Clé vérifiée et enregistrée'));
    expect(pont.enregistrer).toHaveBeenLastCalledWith('mon-id', 'mon-secret');
    expect(target.innerHTML).not.toContain('mon-secret');
    bouton('Supprimer la clé').click();
    await vi.waitFor(() => expect(bouton('Confirmer la suppression')).toBeTruthy());
    expect(pont.oublier).not.toHaveBeenCalled();
    bouton('Confirmer la suppression').click();
    await vi.waitFor(() => expect(target.textContent).toContain('Clé supprimée'));
    expect(target.querySelectorAll('input')).toHaveLength(2);
  } finally {
    await unmount(app);
    target.remove();
  }
});
