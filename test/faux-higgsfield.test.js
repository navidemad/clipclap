// @vitest-environment node
/* La coquille face au faux Higgsfield des essais. Il doit compter les dépenses comme le vrai : sinon un essai vert
   cacherait une vidéo payée deux fois. */
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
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

test('après une vraie commande, le coût relevé tient compte de la promotion que l’estimation ignore', async () => {
  faux.remise = 0.55;
  const s = service();
  const lignes = [{ id: 'tentative-1', sortie: 'video:1', moteur: 'wan', usd: 0.6 }];
  const jamais = () => Promise.reject(new Error('Identifiant déjà connu'));
  expect(await s.creer(demande(), inscrire)).toEqual({ etat: 'acceptee', usd: 0.6 });
  // La vidéo n'est pas arrivée : rien n'est encore certain.
  expect(await s.couts(lignes, jamais)).toEqual([null]);
  await s.suivre('tentative-1', 60000);
  expect(await s.couts(lignes, jamais)).toEqual([0.27]);
  // Le même compte a servi ailleurs : le partage serait faux.
  faux.ailleurs.push({ le: Date.now(), usd: 1 });
  expect(await s.couts(lignes, jamais)).toEqual([null]);
  expect([faux.refus, faux.demandes.length]).toEqual([[], 1]);
});

test('une panne du relevé garde le prix accepté, une demande mal formée est refusée', async () => {
  const s = service();
  await s.creer(demande(), inscrire);
  await s.suivre('tentative-1', 60000);
  const lignes = [{ id: 'tentative-1', sortie: 'video:1', moteur: 'wan', usd: 0.6 }];
  const erreurs = vi.spyOn(console, 'error').mockImplementation(() => {});
  faux.panne('releve', 'couper');
  expect(await s.couts(lignes)).toEqual([null]);
  expect(erreurs.mock.calls.flat().map(String).join()).not.toContain('essai:essai');
  erreurs.mockRestore();
  await expect(s.couts([{ ...lignes[0], sortie: '../x' }])).rejects.toThrow(/invalide/);
  await expect(s.couts([{ ...lignes[0], moteur: 'constructor' }])).rejects.toThrow(/invalide/);
});

test('quatre vidéos acceptées ensemble se récupèrent après réouverture sans nouvel achat', async () => {
  // Perdre une adresse, c'est perdre une vidéo payée.
  const s = service();
  s.stockage = {
    ...stockage,
    async ecrire(o) {
      await new Promise((ok) => setTimeout(ok, 5));
      await stockage.ecrire(o);
    },
  };
  const ids = ['tentative-1', 'tentative-2', 'tentative-3', 'tentative-4'];
  await Promise.all(ids.map((id) => s.creer(demande({ id }), inscrire)));
  expect(Object.keys(donnees.demandesHiggsfield).sort()).toEqual(ids);
  const reprise = service();
  const avant = faux.appels.length;
  const videos = await Promise.all(ids.map((id) => reprise.suivre(id, 60000)));
  expect(videos.map((v) => v.etat)).toEqual(ids.map(() => 'prete'));
  expect(faux.appels.slice(avant).every((a) => a.startsWith('GET '))).toBe(true);
  expect(faux.facture.videos).toBe(4);
});
