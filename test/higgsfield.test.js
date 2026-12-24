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
  await service().enregistrer('identifiant:secret');
  expect(appels).toHaveLength(1);
  const [url, options] = appels[0];
  expect(url).toBe(`${API_HIGGSFIELD}/estimate/alibaba/happy-wan/text-to-video`);
  expect(options.headers.authorization).toBe('Key identifiant:secret');
  // Magi 2 est fermé à la plupart des comptes : l’interroger ici refusait une clé valable.
  expect(JSON.parse(options.body).resolution).toBe('720p');
  // Suivre une redirection donnerait la clé à un autre serveur.
  expect(options.redirect).toBe('error');
});

test('la clé est chiffrée et absente des sauvegardes portables', async () => {
  await service().enregistrer('identifiant:secret');
  expect(service().etat()).toEqual({ cle: true });
  expect(JSON.stringify(donnees)).not.toContain('secret');
  expect(Buffer.from(donnees.accesHiggsfield, 'base64').toString()).not.toContain('secret');
  for (const cle of Object.keys(donnees)) expect(preferences).not.toContain(cle);
  await service().oublier();
  expect(service().etat()).toEqual({ cle: false });
});

test('une clé refusée garde l’ancienne et dit quoi faire, sans recopier la réponse du serveur', async () => {
  await service().enregistrer('ancienne:secret');
  const avant = structuredClone(donnees);
  for (const [statut, message] of [
    [401, /Vérifie-la dans la console/],
    [403, /ton crédit est sur le compte/],
    [404, /n’est pas ouvert à ton compte/],
    [503, /indisponible/],
  ]) {
    reponse = () => Response.json({ detail: 'texte interne' }, { status: statut });
    const erreur = await service()
      .enregistrer('nouvelle:secret')
      .catch((e) => e.message);
    expect(erreur).toMatch(message);
    expect(erreur).not.toContain('texte interne');
  }
  reponse = () => Promise.reject(new Error('nouvelle:secret'));
  await expect(service().enregistrer('nouvelle:secret')).rejects.toThrow(/^Higgsfield ne répond pas/);
  expect(donnees).toEqual(avant);
});

test('un refus 403 dit si la clé est désactivée, expirée, sans crédit ou sans accès à Magi 2', async () => {
  // Une seule phrase pour les trois envoyait chercher du crédit alors que la clé était désactivée.
  for (const [corps, message] of [
    [{ code: 'api_key_disabled', detail: 'x' }, /est désactivée/],
    [{ code: 'api_key_expired', detail: 'x' }, /a expiré/],
    // Réponse réelle du 23 décembre 2026, sur un compte crédité de 100 $.
    [{ detail: 'model_unavailable' }, /Choisis Happy Wan/],
    [{ detail: { code: 'autre', message: 'Refus de id:secret' } }, /ton crédit est sur le compte/],
    [null, /ton crédit est sur le compte/],
  ]) {
    reponse = () => Response.json(corps, { status: 403 });
    const erreur = await service()
      .enregistrer('id:secret')
      .catch((e) => e);
    expect(erreur.message).toMatch(message);
    // Le détail part dans le terminal, que l’utilisateur peut copier dans une demande d’aide.
    expect(JSON.stringify(erreur)).not.toContain('secret');
  }
});

test('une clé mal collée est refusée avant tout appel', async () => {
  for (const cle of ['', 'secret', 'id:', ':secret', 'id:sec:ret', 'id:sec ret', 'id:secret\r\nx', undefined, {}])
    await expect(service().enregistrer(cle)).rejects.toThrow(/identifiant:secret, sans espace/);
  expect(appels).toEqual([]);
});

test('un prix illisible n’est jamais affiché comme gratuit', async () => {
  await service().enregistrer('identifiant:secret');
  expect(await service().estimer(6, 'wan', '720p')).toBe(0.48);
  // La doc annonce un texte. Un nombre est le même prix : le refuser bloquait une clé valable.
  for (const usd of [0.6, '0.60', '6E-1']) {
    reponse = () => Response.json({ usd });
    expect(await service().estimer(6, 'wan', '720p')).toBe(0.6);
  }
  for (const usd of [undefined, '', ' ', 'abc', null, '-1', -1, true, [0.6]]) {
    reponse = () => Response.json({ usd });
    await expect(service().estimer(6, 'wan', '720p')).rejects.toThrow(/prix est illisible/);
  }
  // Sans la forme reçue, un nouveau format resterait impossible à corriger.
  reponse = () => Response.json({ total: 0.6 });
  await expect(service().estimer(6, 'wan', '720p')).rejects.toMatchObject({ reponse: '{"total":0.6}' });
  for (const duree of [3, 31, 6.5, '6']) await expect(service().estimer(duree, 'wan', '720p')).rejects.toThrow(/4 à 30 secondes/);
});

test('le tarif en toutes lettres d’Happy Wan donne le prix de la durée demandée, sans jamais ignorer un supplément', async () => {
  await service().enregistrer('identifiant:secret');
  // Réponse réelle du 23 décembre 2026.
  const tarif =
    'USD per second by resolution: 480p $0.05; 720p $0.10; 1080p $0.20. Price = (total measured input video seconds + output seconds) × rate. Output seconds equal the requested duration.';
  const lire = (pricing_description, duree = 6, definition = '720p') => {
    reponse = () => Response.json({ type: 'description', pricing_description });
    return service().estimer(duree, 'wan', definition);
  };
  expect([await lire(tarif), await lire(tarif, 10), await lire(tarif, 15)]).toEqual([0.6, 1, 1.5]);
  // Les essais en 480p doivent annoncer et payer le tarif 480p.
  expect(await lire(tarif, 6, '480p')).toBe(0.3);
  expect(JSON.parse(appels.at(-1)[1].body).resolution).toBe('480p');
  for (const definition of ['1080p', null]) await expect(lire(tarif, 6, definition)).rejects.toThrow(/Choisis la définition/);
  // Une hausse chez Higgsfield doit se voir avant l’accord de l’utilisateur.
  expect(await lire(tarif.replace('0.10', '0.125'))).toBe(0.75);
  for (const inconnu of [
    tarif.replace('720p $0.10; ', ''),
    tarif.replace('720p $0.10', '720p $0'),
    `${tarif} Audio adds $0.05 per second.`,
    `${tarif} A 20% surcharge applies.`,
    tarif.replace('USD per second', 'USD per minute'),
    'Contact sales',
  ])
    await expect(lire(inconnu)).rejects.toThrow(/prix est illisible/);
});

test('sans clé, ou avec une clé d’un autre ordinateur, rien ne part', async () => {
  await expect(service().estimer(6, 'wan', '720p')).rejects.toThrow(/Ajoute ta clé/);
  donnees.accesHiggsfield = 'AAAA';
  const casse = { ...coffre, decryptStringAsync: async () => Promise.reject(new Error('trousseau')) };
  await expect(new Higgsfield(stockage, casse).estimer(6, 'wan', '720p')).rejects.toThrow(/Colle-la de nouveau/);
  // La page doit distinguer une clé à ajouter d'une clé à recoller, sans relire la phrase.
  vi.spyOn(console, 'error').mockImplementation(() => {});
  expect(await new Higgsfield(stockage, casse).prix(6, 'wan', '720p')).toMatchObject({ code: 'cle' });
  delete donnees.accesHiggsfield;
  expect(await service().prix(6, 'wan', '720p')).toMatchObject({ code: 'cle_absente' });
  expect(appels).toEqual([]);
});

test('l’écran vide le champ après l’enregistrement et ne réaffiche jamais la clé', async () => {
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
    await vi.waitFor(() => expect(target.querySelectorAll('input')).toHaveLength(1));
    const champ = target.querySelector('input');
    expect(champ.type).toBe('password');
    expect(bouton('Vérifier et enregistrer').disabled).toBe(true);
    champ.value = ' mon-id:mon-secret ';
    champ.dispatchEvent(new Event('input', { bubbles: true }));
    await vi.waitFor(() => expect(bouton('Vérifier et enregistrer').disabled).toBe(false));
    const envoyer = () => target.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    envoyer();
    // Après un refus, la saisie reste à corriger au lieu d'être à recopier.
    await vi.waitFor(() => expect(target.querySelector('[role=alert]').textContent).toBe('Clé refusée'));
    expect(champ.value).toBe(' mon-id:mon-secret ');
    envoyer();
    await vi.waitFor(() => expect(target.textContent).toContain('Clé vérifiée et enregistrée'));
    expect(pont.enregistrer).toHaveBeenLastCalledWith('mon-id:mon-secret');
    expect(target.innerHTML).not.toContain('mon-secret');
    bouton('Supprimer la clé').click();
    await vi.waitFor(() => expect(bouton('Confirmer la suppression')).toBeTruthy());
    expect(pont.oublier).not.toHaveBeenCalled();
    bouton('Confirmer la suppression').click();
    await vi.waitFor(() => expect(target.textContent).toContain('Clé supprimée'));
    expect(target.querySelectorAll('input')).toHaveLength(1);
  } finally {
    await unmount(app);
    target.remove();
  }
});
