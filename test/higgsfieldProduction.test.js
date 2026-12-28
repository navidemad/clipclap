// @vitest-environment node
/* La production Higgsfield côté coquille, avec un faux serveur Higgsfield. Chaque règle évite une vidéo payée pour rien. */
import { createServer } from 'node:http';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { Higgsfield } from '../desktop/src/higgsfield.ts';
import { magi } from '../src/lib/magiMedia';

let donnees;
let appels;
let repondre;
let serveur;
let base;
const stockage = {
  lire: (cle) => (cle in donnees ? { [cle]: structuredClone(donnees[cle]) } : {}),
  ecrire: async (o) => void Object.assign(donnees, structuredClone(o)),
  retirer: async (cle) => void delete donnees[cle],
};
const coffre = { encryptStringAsync: async (t) => Buffer.from(t), decryptStringAsync: async (b) => ({ result: b.toString() }) };
const service = () => Object.assign(new Higgsfield(stockage, coffre, base), { rythme: 0.001 });
const png = `data:image/png;base64,${Buffer.from('image').toString('base64')}`;
const demande = (plus) => ({
  id: 'tentative-1',
  modele: 'wan',
  definition: '720p',
  prompt: 'IMAGES…',
  duree: 6,
  images: [png, png],
  prix: 0.48,
  ...plus,
});
// Le moteur enregistre la tentative, puis exécute l'envoi une seule fois.
const inscrire = async (envoyer) => void envoyer();
const envois = () => appels.filter((a) => a.url === '/alibaba/happy-wan/reference-to-video');
const generation = () => ({ request_id: 'r1', status: 'queued', status_url: `${base}/requests/r1/status` });

beforeEach(async () => {
  donnees = { accesHiggsfield: Buffer.from('id:secret').toString('base64') };
  appels = [];
  repondre = {};
  serveur = createServer(async (req, res) => {
    const morceaux = [];
    for await (const m of req) morceaux.push(m);
    const corps = Buffer.concat(morceaux).toString();
    appels.push({ methode: req.method, url: req.url, entetes: req.headers, corps });
    const speciale = repondre[req.url]?.();
    if (speciale === 'couper') return req.socket.destroy();
    const [statut, valeur] = speciale ?? [
      200,
      {
        '/files/generate-upload-url': {
          public_url: `${base}/public/${appels.length}.png`,
          upload_url: `${base}/depot`,
          upload_headers: { 'Content-Type': 'image/png', 'x-amz-tagging': 'retention=temporary' },
        },
        '/estimate/alibaba/happy-wan/reference-to-video': { usd: '0.48' },
        '/alibaba/happy-wan/reference-to-video': generation(),
        '/requests/r1/status': { status: 'completed', video: { url: `${base}/video.mp4` } },
        '/video.mp4': 'mp4',
      }[req.url] ?? {},
    ];
    res.writeHead(statut, { 'content-type': 'application/json' });
    res.end(typeof valeur === 'string' ? valeur : JSON.stringify(valeur));
  });
  await new Promise((ok) => serveur.listen(0, '127.0.0.1', ok));
  base = `http://127.0.0.1:${serveur.address().port}`;
});
afterEach(() => {
  serveur.closeAllConnections();
  return new Promise((ok) => serveur.close(ok));
});

test('une scène part avec ses images dans l’ordre, en vertical, et la vidéo revient', async () => {
  const h = service();
  expect(await h.creer(demande(), inscrire)).toEqual({ etat: 'acceptee', usd: 0.48 });
  const [envoi] = envois();
  expect(envoi.entetes['idempotency-key']).toBe('tentative-1');
  const corps = JSON.parse(envoi.corps);
  // Sans format explicite, le modèle peut rendre une vidéo horizontale.
  expect(corps).toMatchObject({ aspect_ratio: '9:16', duration: 6, generate_audio: true });
  expect(corps.image_urls).toEqual([`${base}/public/1.png`, `${base}/public/3.png`]);
  // Le prix accepté porte sur la demande exacte, pas sur une autre.
  expect(JSON.parse(appels.find((a) => a.url.startsWith('/estimate')).corps)).toEqual(corps);
  const depot = appels.find((a) => a.url === '/depot');
  // Le stockage signe ces en-têtes : un type absent ou doublé fait refuser l’image.
  expect(depot.entetes['x-amz-tagging']).toBe('retention=temporary');
  expect(depot.entetes['content-type']).toBe('image/png');
  expect(depot.entetes.authorization).toBeUndefined();
  expect(depot.corps).toBe('image');
  const suivi = await h.suivre('tentative-1', 5000);
  expect(Buffer.from(suivi.video).toString()).toBe('mp4');
  expect(appels.find((a) => a.url === '/video.mp4').entetes.authorization).toBeUndefined();
});

test('chaque modèle part à sa propre adresse, dans la définition la moins chère utile au montage', async () => {
  for (const [modele, chemin, resolution, definition = '720p'] of [
    // Le montage agrandit le 720p : demander le 1080p d’Happy Wan doublerait la facture sans l’accord de l’utilisateur.
    ['wan', '/alibaba/happy-wan/reference-to-video', '720p'],
    // Un essai choisi et confirmé en 480p ne doit pas partir en 720p, deux fois plus cher.
    ['wan', '/alibaba/happy-wan/reference-to-video', '480p', '480p'],
    ['magi', '/sand/magi-2/reference-to-video', '1080p'],
  ]) {
    appels = [];
    repondre[`/estimate${chemin}`] = () => [200, { usd: '0.48' }];
    repondre[chemin] = () => [200, generation()];
    expect(await service().creer(demande({ id: `tentative-${modele}-${resolution}`, modele, definition }), inscrire)).toMatchObject({
      etat: 'acceptee',
    });
    const payants = appels.filter((a) => a.url.endsWith('/reference-to-video') && !a.url.startsWith('/estimate'));
    expect(payants.map((a) => [a.url, JSON.parse(a.corps).resolution])).toEqual([[chemin, resolution]]);
  }
  appels = [];
  expect(await service().creer(demande({ modele: 'autre' }), inscrire)).toMatchObject({ etat: 'refusee' });
  expect(appels).toEqual([]);
});

test('un tarif en toutes lettres qui augmente arrête aussi l’envoi payant', async () => {
  const tarif = (prix) => ({
    pricing_description: `USD per second by resolution: 480p $0.05; 720p $${prix}. Price = output seconds × rate.`,
  });
  const estimation = '/estimate/alibaba/happy-wan/reference-to-video';
  repondre[estimation] = () => [200, tarif('0.12')];
  expect(await service().creer(demande({ prix: 0.6 }), inscrire)).toMatchObject({
    etat: 'refusee',
    message: expect.stringMatching(/0,72.*0,60/),
  });
  expect(appels.some((a) => a.url === '/alibaba/happy-wan/reference-to-video')).toBe(false);
  repondre[estimation] = () => [200, tarif('0.10')];
  expect(await service().creer(demande({ prix: 0.6 }), inscrire)).toMatchObject({ etat: 'acceptee', usd: 0.6 });
});

test('un prix supérieur à celui confirmé arrête tout avant l’envoi payant', async () => {
  repondre['/estimate/alibaba/happy-wan/reference-to-video'] = () => [200, { usd: '0.60' }];
  const r = await service().creer(demande(), inscrire);
  expect(r).toMatchObject({ etat: 'refusee', message: expect.stringMatching(/0,60.*0,48/) });
  expect(envois()).toHaveLength(0);
  expect(await service().creer(demande({ prix: 0 }), inscrire)).toMatchObject({ etat: 'refusee' });
});

test('une réponse perdue rejoue la même demande avec la même clé, donc sans seconde facture', async () => {
  let essais = 0;
  repondre['/alibaba/happy-wan/reference-to-video'] = () => (++essais < 3 ? 'couper' : undefined);
  expect(await service().creer(demande(), inscrire)).toMatchObject({ etat: 'acceptee' });
  expect(envois()).toHaveLength(3);
  expect(new Set(envois().map((e) => e.entetes['idempotency-key'] + e.corps)).size).toBe(1);
});

test('sans confirmation, la demande reste incertaine : la dire refusée pousserait à payer deux fois', async () => {
  let essais = 0;
  repondre['/alibaba/happy-wan/reference-to-video'] = () => (++essais === 1 ? 'couper' : [403, {}]);
  expect(await service().creer(demande(), inscrire)).toMatchObject({ etat: 'incertaine' });
  repondre['/alibaba/happy-wan/reference-to-video'] = () => [503, {}];
  expect(await service().creer(demande({ id: 'tentative-2' }), inscrire)).toMatchObject({ etat: 'incertaine' });
});

test('un refus net avant toute acceptation permet de réessayer', async () => {
  repondre['/alibaba/happy-wan/reference-to-video'] = () => [403, { detail: 'texte interne' }];
  const r = await service().creer(demande(), inscrire);
  expect(r.etat).toBe('refusee');
  expect(r.message).toMatch(/crédit/);
  expect(envois()).toHaveLength(1);
});

test('si le moteur refuse la tentative, rien n’est envoyé', async () => {
  const r = await service().creer(demande(), async () => {
    throw new Error('Une demande est déjà en cours.');
  });
  expect(r).toEqual({ etat: 'refusee', message: 'Une demande est déjà en cours.', code: 'panne' });
  expect(envois()).toHaveLength(0);
});

test('après un redémarrage, la vidéo se récupère sans nouvel envoi', async () => {
  await service().creer(demande(), inscrire);
  appels = [];
  const suivi = await service().suivre('tentative-1', 0);
  expect(suivi.etat).toBe('prete');
  expect(appels.every((a) => a.methode === 'GET')).toBe(true);
  expect(await service().suivre('inconnue', 0)).toMatchObject({ etat: 'erreur' });
});

test('une coupure pendant l’attente ne perd pas la vidéo', async () => {
  const h = service();
  await h.creer(demande(), inscrire);
  const suite = [() => 'couper', () => [502, {}], () => [200, { status: 'in_progress' }], () => undefined];
  repondre['/requests/r1/status'] = () => suite.shift()();
  expect((await h.suivre('tentative-1', 60000)).etat).toBe('prete');
});

test('seul un échec annoncé par Higgsfield est définitif', async () => {
  const h = service();
  await h.creer(demande(), inscrire);
  for (const [reponse, etat] of [
    [[200, { status: 'nsfw' }], 'echec'],
    [[200, { status: 'failed', error: 'texte interne' }], 'echec'],
    [[200, { status: 'queued' }], 'attente'],
    [[401, {}], 'erreur'],
  ]) {
    repondre['/requests/r1/status'] = () => reponse;
    const suivi = await h.suivre('tentative-1', 0);
    expect(suivi.etat).toBe(etat);
    expect(suivi.message).not.toContain('texte interne');
  }
});

test('l’adresse de suivi ne peut pas emmener la clé ailleurs que chez Higgsfield', async () => {
  repondre['/alibaba/happy-wan/reference-to-video'] = () => [200, { request_id: 'r1', status_url: 'https://exemple.test/vol' }];
  expect(await service().creer(demande(), inscrire)).toMatchObject({ etat: 'incertaine' });
  expect(donnees.demandesHiggsfield).toBeUndefined();
});

test('arrêter l’attente rend la main tout de suite et garde la demande récupérable', async () => {
  const h = Object.assign(service(), { rythme: 1 });
  await h.creer(demande(), inscrire);
  repondre['/requests/r1/status'] = () => [200, { status: 'in_progress' }];
  const attente = h.suivre('tentative-1', 60000);
  await new Promise((ok) => setTimeout(ok, 50));
  h.lacher('tentative-1');
  expect(await attente).toMatchObject({ etat: 'erreur', message: 'Arrêté', code: 'panne' });
  repondre = {};
  expect((await h.suivre('tentative-1', 0)).etat).toBe('prete');
});

test('arrêter pendant la préparation empêche l’envoi payant', async () => {
  const h = service();
  repondre['/files/generate-upload-url'] = () => void h.lacher('tentative-1');
  expect(await h.creer(demande(), inscrire)).toEqual({ etat: 'refusee', message: 'Arrêté', code: 'panne' });
  repondre = { '/estimate/alibaba/happy-wan/reference-to-video': () => void h.lacher('tentative-2') };
  expect(await h.creer(demande({ id: 'tentative-2' }), inscrire)).toEqual({ etat: 'refusee', message: 'Arrêté', code: 'panne' });
  // L’arrêt peut aussi tomber pendant l’attente du moteur.
  repondre = {};
  const tardif = async (envoyer) => {
    h.lacher('tentative-3');
    await envoyer();
  };
  expect(await h.creer(demande({ id: 'tentative-3' }), tardif)).toEqual({ etat: 'refusee', message: 'Arrêté', code: 'panne' });
  expect(envois()).toHaveLength(0);
});

test('les premières observations Happy Wan datent les étapes sans nouvelle lecture ni nouvelle génération', async () => {
  let ms = 0;
  const horloge = vi.spyOn(performance, 'now').mockImplementation(() => ms);
  const etapes = ['queued', 'queued', 'in_progress', 'in_progress', 'completed'];
  repondre['/alibaba/happy-wan/reference-to-video'] = () => {
    ms += 450;
    return [200, generation()];
  };
  repondre['/requests/r1/status'] = () => {
    ms += 3000;
    const status = etapes.shift();
    return [200, { status, video: { url: `${base}/video.mp4` } }];
  };
  repondre['/video.mp4'] = () => {
    ms += 250;
    return [200, 'mp4'];
  };
  const h = service();
  const commande = {
    cmd: 'run',
    requestId: 'tentative-1',
    modele: 'wan',
    definition: '720p',
    prix: 0.48,
    files: [{ data: png }],
    prompt: 'Scène 9',
    duration: 6,
    timeout: 60000,
  };
  try {
    const resultat = await magi(commande, new AbortController().signal, undefined, {
      creer: (d) => h.creer(d, inscrire),
      suivre: (id, delai) => h.suivre(id, delai),
    });
    expect(resultat.ok).toBe(true);
    expect(resultat.acceptationMs).toBe(450);
    expect(resultat.suiviWan).toEqual({
      lectures: 5,
      fileObserveeMs: 3000,
      traitementObserveMs: 9000,
      finObserveeMs: 15000,
      telechargementMs: 250,
    });
    expect(envois()).toHaveLength(1);
    expect(appels.filter((a) => a.url === '/requests/r1/status')).toHaveLength(5);
    expect(appels.filter((a) => a.url === '/video.mp4')).toHaveLength(1);
  } finally {
    horloge.mockRestore();
  }
});

test('la récupération ne confond pas le temps hors ligne avec le traitement d’une vidéo', async () => {
  const h = service();
  await h.creer(demande(), inscrire);
  repondre['/requests/r1/status'] = () => [200, { status: 'queued' }];
  const avant = await h.suivre('tentative-1', 0);
  expect(avant).toMatchObject({ etat: 'attente', suiviWan: { lectures: 1, fileObserveeMs: expect.any(Number) } });
  repondre = {};
  const apres = await service().suivre('tentative-1', 0);
  expect(apres.suiviWan).toEqual({ lectures: 1, finObserveeMs: expect.any(Number), telechargementMs: expect.any(Number) });
  expect(envois()).toHaveLength(1);
});
