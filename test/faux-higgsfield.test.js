// @vitest-environment node
/* La coquille face au faux Higgsfield des essais. Il doit compter les dépenses comme le vrai : sinon un essai vert
   cacherait une vidéo payée deux fois. */
import { afterEach, beforeEach, expect, test } from 'vitest';
import { Higgsfield } from '../desktop/src/higgsfield.ts';
import { CLE_ESSAI, fauxHiggsfield } from './electron/faux-higgsfield.mjs';
import { scenes, videoDe } from './fixtures/garage-de-tino/film-tino.mjs';

let donnees;
let faux;
const stockage = {
  lire: (cle) => (cle in donnees ? { [cle]: structuredClone(donnees[cle]) } : {}),
  ecrire: async (o) => void Object.assign(donnees, structuredClone(o)),
  retirer: async (cle) => void delete donnees[cle],
};
const coffre = { encryptStringAsync: async (t) => Buffer.from(t), decryptStringAsync: async (b) => ({ result: b.toString() }) };
const service = () => Object.assign(new Higgsfield(stockage, coffre, faux.adresse), { rythme: 0.001 });
const url = (octets) => `data:image/webp;base64,${octets.toString('base64')}`;
const [scene] = scenes;
const demande = (plus) => ({
  id: 'tentative-1',
  modele: 'wan',
  definition: '720p',
  prompt: 'IMAGES: @Image1',
  duree: scene.duree,
  images: [url(scene.image)],
  prix: 0.6,
  ...plus,
});
const inscrire = async (envoyer) => void envoyer();

beforeEach(async () => {
  donnees = {};
  faux = await fauxHiggsfield({ video: videoDe });
  await service().enregistrer(CLE_ESSAI);
});
afterEach(() => faux.fermer());

test('une vidéo passe par toutes les étapes et revient avec le fichier de sa scène', async () => {
  const s = service();
  expect(await s.creer(demande(), inscrire)).toEqual({ etat: 'acceptee', usd: 0.6 });
  const { etat, video } = await s.suivre('tentative-1', 60000);
  expect(etat).toBe('prete');
  expect(Buffer.from(video).equals(scene.video)).toBe(true);
  expect(faux.appels.filter((a) => a.endsWith('/status'))).toHaveLength(3);
  expect([faux.facture, faux.refus]).toEqual([{ videos: 1, usd: 0.6 }, []]);
});

test('une réponse perdue après le paiement est rejouée sans deuxième facture', async () => {
  faux.panne('envoi', 'perdre');
  expect(await service().creer(demande(), inscrire)).toMatchObject({ etat: 'acceptee' });
  expect(faux.appels.filter((a) => a === 'POST /alibaba/happy-wan/reference-to-video')).toHaveLength(2);
  expect(faux.facture.videos).toBe(1);
});

test('une hausse de prix, une clé inconnue ou un contenu refusé ne coûtent rien', async () => {
  faux.tarifs['720p'] = 0.2;
  expect(await service().creer(demande(), inscrire)).toMatchObject({ etat: 'refusee', message: expect.stringMatching(/1,20/) });
  // Une vraie clé collée dans l’app d’essai ne doit rien ouvrir.
  await expect(service().enregistrer('vraie:cle')).rejects.toThrow(/refuse cette clé/);
  expect(faux.demandes).toEqual([]);
  faux.tarifs['720p'] = 0.1;
  for (const fin of ['nsfw', 'failed']) {
    faux.etapes = ['queued', fin];
    const id = `tentative-${fin}`;
    await service().creer(demande({ id }), inscrire);
    expect(await service().suivre(id, 60000)).toMatchObject({ etat: 'echec' });
  }
  expect(faux.demandes).toHaveLength(2);
  expect(faux.facture).toEqual({ videos: 0, usd: 0 });
});

test('le faux service refuse ce que le vrai refuserait, au lieu de rendre une vidéo', async () => {
  // Sans ces refus, une régression de la demande passerait tous les essais et échouerait chez l’utilisateur.
  expect(await service().creer(demande({ prompt: 'IMAGES: @Image2' }), inscrire)).toMatchObject({ etat: 'refusee' });
  const envoyer = (corps) =>
    fetch(`${faux.adresse}/alibaba/happy-wan/reference-to-video`, {
      method: 'POST',
      headers: { authorization: `Key ${CLE_ESSAI}`, 'idempotency-key': 'x' },
      body: JSON.stringify({ prompt: 'a', duration: 6, resolution: '720p', aspect_ratio: '9:16', generate_audio: true, ...corps }),
    });
  expect((await envoyer({ image_urls: [`${faux.adresse}/public/9`] })).status).toBe(422);
  expect((await envoyer({ duration: 60 })).status).toBe(422);
  expect(faux.refus).toEqual(['@Image2 sans image', expect.stringMatching(/jamais déposée/), 'durée 60']);
  expect(faux.demandes).toEqual([]);
});
