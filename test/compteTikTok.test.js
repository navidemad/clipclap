// @vitest-environment node
// Le vrai service, sa vraie adresse de retour et un faux TikTok en HTTP. Aucun appel ne sort de l'ordinateur.
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { CompteTikTok } from '../desktop/src/compte-tiktok.ts';
import { Stockage } from '../desktop/src/stockage.ts';
import { ajouterPoint, bilan, lireProfil, lireVideos, PERIODE } from '../src/lib/compteTikTok.ts';

const CLE = 'sbawclefdetest';
const SECRET = 'SecretDeTest0123456789';
const DROITS = 'user.info.basic,user.info.stats,video.list';
// Un coffre réversible mais illisible à l'œil : rien de secret ne doit apparaître en clair.
const coffre = {
  encryptStringAsync: async (t) => Buffer.from([...t].reverse().join('')),
  decryptStringAsync: async (b) => ({ result: [...b.toString()].reverse().join('') }),
};

let dossier, serveur, tiktok, service, ouvertes;
const fichier = () => join(dossier, 'compte-tiktok.json');
const lancer = (ouvrir) =>
  new CompteTikTok(new Stockage(fichier()), coffre, ouvrir, () => {}, `http://127.0.0.1:${serveur.address().port}`);
/** Requête brute : `fetch` ne laisse pas choisir l'en-tête Host. */
const visiter = (url, headers = {}) =>
  new Promise((ok, non) => {
    request(url, { headers }, (res) => {
      let corps = '';
      res.on('data', (d) => (corps += d));
      res.on('end', () => ok({ statut: res.statusCode, corps }));
    })
      .on('error', non)
      .end();
  });
const retour = (url, reponse) => {
  const { searchParams } = new URL(url);
  return `${searchParams.get('redirect_uri')}?${new URLSearchParams({ state: searchParams.get('state'), ...reponse })}`;
};
/** Le créateur accepte sur la page de TikTok, qui rouvre l'adresse de retour. */
const accepter = async (url) => {
  ouvertes.push(url);
  void visiter(retour(url, { code: 'code-recu', scopes: DROITS }));
};
const video = (id, vues, creee, autres = {}) => ({
  id,
  title: `Film ${id}`,
  create_time: Math.floor(creee / 1000),
  view_count: vues,
  ...autres,
});

beforeEach(async () => {
  dossier = mkdtempSync(join(tmpdir(), 'clipclap-tiktok-'));
  ouvertes = [];
  tiktok = { appels: [], compte: 'moi', abonnes: 1200, videos: [], droits: DROITS, numero: 0, valide: '', renouvellement: '', duree: 7200 };
  serveur = createServer(async (req, res) => {
    let corps = '';
    for await (const d of req) corps += d;
    const { pathname } = new URL(req.url, 'http://tiktok');
    const champs = Object.fromEntries(new URLSearchParams(corps));
    tiktok.appels.push({ chemin: pathname, champs, corps });
    const repondre = (statut, objet) => res.writeHead(statut, { 'content-type': 'application/json' }).end(JSON.stringify(objet));
    if (tiktok.panne) return repondre(503, {});
    // Constaté sur le vrai serveur : « ;charset=UTF-8 », que `fetch` ajoute seul, fait refuser la demande. Ses refus arrivent en 200.
    if (pathname.startsWith('/v2/oauth/') && req.headers['content-type'] !== 'application/x-www-form-urlencoded')
      return repondre(200, { error: 'invalid_request', error_description: 'The request parameters are malformed.' });
    if (pathname === '/v2/oauth/revoke/') return repondre(200, {});
    if (pathname === '/v2/oauth/token/') {
      if (champs.client_secret !== SECRET) return repondre(200, { error: 'invalid_client', error_description: 'texte interne' });
      if (champs.grant_type === 'refresh_token' && champs.refresh_token !== tiktok.renouvellement)
        return repondre(200, { error: 'invalid_grant', error_description: 'texte interne' });
      tiktok.numero++;
      tiktok.valide = `act.${tiktok.numero}`;
      tiktok.renouvellement = `rft.${tiktok.numero}`;
      return repondre(200, {
        access_token: tiktok.valide,
        refresh_token: tiktok.renouvellement,
        expires_in: tiktok.duree,
        open_id: tiktok.compte,
        scope: tiktok.droits,
      });
    }
    if (req.headers.authorization !== `Bearer ${tiktok.valide}`)
      return repondre(401, { data: {}, error: { code: 'access_token_invalid' } });
    if (tiktok.panneLecture) return repondre(503, {});
    const ok = { code: 'ok', message: '' };
    if (pathname === '/v2/user/info/')
      return repondre(200, { data: { user: { open_id: tiktok.compte, display_name: 'Tino', follower_count: tiktok.abonnes } }, error: ok });
    const { cursor = 0, max_count } = JSON.parse(corps);
    const fin = cursor + max_count;
    repondre(200, { data: { videos: tiktok.videos.slice(cursor, fin), cursor: fin, has_more: fin < tiktok.videos.length }, error: ok });
  });
  await new Promise((ok) => serveur.listen(0, '127.0.0.1', ok));
  service = lancer(accepter);
});
afterEach(() => {
  vi.useRealTimers();
  serveur.close();
  serveur.closeAllConnections();
  rmSync(dossier, { recursive: true, force: true });
});
const renouvellements = () => tiktok.appels.filter((a) => a.champs.grant_type === 'refresh_token').length;

describe('connexion', () => {
  test('l’accord donné dans le navigateur suffit, et la page ne reçoit ni clé ni jeton', async () => {
    tiktok.videos = [video('1', 500, Date.now())];
    const etat = await service.connecter(CLE, SECRET);
    expect(etat).toMatchObject({ cle: true, connecte: true, releve: { nom: 'Tino', abonnes: 1200, videos: [{ id: '1', vues: 500 }] } });
    expect(JSON.stringify(etat)).not.toMatch(/act\.|rft\.|moi/);
    expect(JSON.stringify(etat)).not.toContain(SECRET);
    // Le disque non plus : une copie du dossier de données ne doit pas donner accès au compte.
    expect(readFileSync(fichier(), 'utf8')).not.toMatch(new RegExp(`${CLE}|${SECRET}|act\\.|rft\\.`));
  });

  test('la demande suit la variante de TikTok : empreinte en hexadécimal et droits de lecture seulement', async () => {
    await service.connecter(CLE, SECRET);
    const demande = Object.fromEntries(new URL(ouvertes[0]).searchParams);
    const { champs } = tiktok.appels.find((a) => a.champs.grant_type === 'authorization_code');
    // En base64url, comme le veut la norme, TikTok refuse l'échange.
    expect(demande.code_challenge).toBe(createHash('sha256').update(champs.code_verifier).digest('hex'));
    expect(champs.code_verifier).toMatch(/^[\w.~-]{43,128}$/);
    expect(champs.redirect_uri).toBe(demande.redirect_uri);
    expect(demande.redirect_uri).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/callback\/$/);
    expect(demande.scope).toBe(DROITS);
    // Le secret ne passe jamais par le navigateur, qui garde l'historique des adresses.
    expect(ouvertes[0]).not.toContain(SECRET);
  });

  test('une autre page ne peut pas répondre à la place de TikTok', async () => {
    const statuts = [];
    service = lancer(async (url) => {
      const bonne = retour(url, { code: 'code-recu' });
      const { host } = new URL(bonne);
      void (async () => {
        statuts.push((await visiter(retour(url, { code: 'pirate', state: 'devine' }))).statut);
        statuts.push((await visiter(retour(url, { error: 'access_denied', state: '' }))).statut);
        // Un site ouvert ailleurs peut faire pointer son nom vers cet ordinateur.
        statuts.push((await visiter(bonne, { host: `pirate.example:${host.split(':')[1]}` })).statut);
        statuts.push((await visiter(bonne)).statut);
      })();
    });
    await service.connecter(CLE, SECRET);
    expect(statuts).toEqual([404, 404, 404, 200]);
    expect(tiktok.appels[0].champs.code).toBe('code-recu');
  });

  test('un refus ou une clé fausse garde le compte déjà relié et dit quoi faire', async () => {
    await service.connecter(CLE, SECRET);
    const avant = readFileSync(fichier(), 'utf8');
    await expect(service.connecter(CLE, 'MauvaisSecret')).rejects.toThrow(/refuse cette clé. Recopie/);
    service = lancer(async (url) => void visiter(retour(url, { error: 'access_denied' })));
    await expect(service.connecter()).rejects.toThrow(/accepte les autorisations/);
    expect(readFileSync(fichier(), 'utf8')).toBe(avant);
  });

  test('sans le droit de lire les vidéos, l’accès est rendu à TikTok plutôt que gardé à moitié', async () => {
    tiktok.droits = 'user.info.basic';
    await expect(service.connecter(CLE, SECRET)).rejects.toThrow(/accepte les autorisations/);
    expect(tiktok.appels.at(-1)).toMatchObject({ chemin: '/v2/oauth/revoke/', champs: { token: 'act.1' } });
    expect(service.etat()).toEqual({ cle: false, connecte: false });
  });

  test('annuler arrête l’attente et ferme l’adresse de retour', async () => {
    let adresse;
    service = lancer(async (url) => {
      adresse = retour(url, { code: 'trop-tard' });
    });
    const attente = service.connecter(CLE, SECRET);
    await vi.waitFor(() => expect(adresse).toBeTruthy());
    service.annuler();
    await expect(attente).rejects.toThrow('Connexion annulée.');
    await expect(visiter(adresse)).rejects.toThrow();
    expect(tiktok.appels).toEqual([]);
  });

  test.each([
    [undefined, SECRET],
    [CLE, undefined],
    ['avec espace', SECRET],
    [CLE, {}],
  ])('une clé incomplète n’ouvre pas TikTok (%s, %s)', async (cle, secret) => {
    await expect(service.connecter(cle, secret)).rejects.toThrow(/en entier, sans espace/);
    expect(ouvertes).toEqual([]);
  });
});

describe('relevés', () => {
  test('un jeton expiré se renouvelle une seule fois, et le nouveau sert au relevé suivant', async () => {
    // TikTok annule l'ancien jeton de renouvellement : le réutiliser couperait l'accès du créateur.
    tiktok.duree = 1;
    await service.connecter(CLE, SECRET);
    const avant = renouvellements();
    tiktok.duree = 7200;
    await Promise.all([service.relever(), service.relever()]);
    expect(renouvellements()).toBe(avant + 1);
    // Après un redémarrage, seul ce qui est écrit sur le disque compte.
    tiktok.valide = 'revoque-par-tiktok';
    expect(await lancer(accepter).relever()).toMatchObject({ connecte: true });
    expect(renouvellements()).toBe(avant + 2);
  });

  test('une panne garde l’accès et le dernier relevé, un retrait dans TikTok demande de se reconnecter sans recoller la clé', async () => {
    await service.connecter(CLE, SECRET);
    tiktok.panne = true;
    await expect(service.relever()).rejects.toThrow(/indisponible/);
    expect(service.etat()).toMatchObject({ connecte: true, releve: { abonnes: 1200 } });
    tiktok.panne = false;
    tiktok.valide = tiktok.renouvellement = 'retire';
    const erreur = await service.relever().catch((e) => e.message);
    expect(erreur).toMatch(/Reconnecte ton compte/);
    expect(erreur).not.toContain('texte interne');
    expect(service.etat()).toMatchObject({ cle: true, connecte: false, releve: { abonnes: 1200 } });
    expect(await service.connecter()).toMatchObject({ connecte: true });
  });

  test('toutes les pages de vidéos sont lues', async () => {
    tiktok.videos = Array.from({ length: 45 }, (_, i) => video(String(i + 1), 10, Date.now()));
    const { releve, bilan } = await service.connecter(CLE, SECRET);
    expect(releve.videos).toHaveLength(45);
    expect(bilan.vues30).toEqual({ vues: 450, complet: true });
  });

  test('un autre compte repart de zéro : ses vues ne se comparent pas à celles du précédent', async () => {
    tiktok.videos = [video('1', 5000, Date.now() - 2 * PERIODE)];
    await service.connecter(CLE, SECRET);
    tiktok.compte = 'autre';
    tiktok.videos = [video('1', 90000, Date.now() - 2 * PERIODE)];
    expect((await service.connecter()).bilan.vues30).toEqual({ vues: 0, complet: false });
    // Même si sa première lecture échoue, l'écran ne doit pas lui prêter les abonnés du précédent.
    tiktok.compte = 'troisieme';
    tiktok.panneLecture = true;
    await expect(service.connecter()).rejects.toThrow(/indisponible/);
    expect(service.etat()).toEqual({ cle: true, connecte: true });
  });

  test('déconnecter efface tout de ce poste, même sans Internet, et dit si TikTok l’a confirmé', async () => {
    await service.connecter(CLE, SECRET);
    expect(await service.oublier()).toEqual({ revoque: true });
    expect(JSON.parse(readFileSync(fichier(), 'utf8'))).toEqual({});
    await service.connecter(CLE, SECRET);
    tiktok.panne = true;
    expect(await service.oublier()).toEqual({ revoque: false });
    expect(service.etat()).toEqual({ cle: false, connecte: false });
  });
});

describe('calculs', () => {
  const JOUR = 24 * 3600 * 1000;
  const le = Date.UTC(2026, 11, 28, 12);
  const film = (id, vues, age) => ({ id, vues, creee: le - age * JOUR });
  const releve = (videos, abonnes = 1000, autres = {}) => ({ le, nom: 'Tino', abonnes, videos, ...autres });
  const point = (age, vues, abonnes = 900) => ({ le: le - age * JOUR, abonnes, vues });

  test('les vues sur 30 jours retirent celles d’avant et comptent en entier les nouveaux films', () => {
    const r = releve([film('ancien', 50_000, 90), film('neuf', 8000, 5)]);
    expect(bilan(r, [point(30, { ancien: 42_000 })]).vues30).toEqual({ vues: 16_000, complet: true });
  });
  test('sans 30 jours de relevés, le total est un minimum annoncé comme tel', () => {
    // Annoncer 58 000 ferait croire le seuil presque atteint.
    const r = releve([film('ancien', 50_000, 90), film('neuf', 8000, 5)]);
    expect(bilan(r, []).vues30).toEqual({ vues: 8000, complet: false });
    expect(bilan(r, [point(10, { ancien: 49_000 })]).vues30).toEqual({ vues: 9000, complet: false });
    // Un trou de plusieurs semaines : le vieux relevé ferait compter des vues trop anciennes.
    expect(bilan(r, [point(34, { ancien: 10_000 })]).vues30).toEqual({ vues: 8000, complet: false });
  });
  test('un film ancien redevenu public, un compteur qui baisse ou un compteur absent n’inventent aucune vue', () => {
    const r = releve([film('revenu', 70_000, 90), film('baisse', 100, 90), film('inconnu', null, 2)]);
    expect(bilan(r, [point(30, { baisse: 150 })]).vues30).toEqual({ vues: 0, complet: false });
  });
  test('un compte trop grand pour être lu en entier ne passe jamais pour complet', () => {
    expect(bilan(releve([film('neuf', 8000, 5)], 1000, { partiel: true }), []).vues30.complet).toBe(false);
  });
  test('le taux d’abonnement compare abonnés et vues sur la même période, et attend 1 000 vues', () => {
    const r = releve([film('ancien', 50_000, 90)], 1000);
    expect(bilan(r, [point(20, { ancien: 30_000 }, 900)]).taux).toEqual({ valeur: 5, depuis: le - 20 * JOUR });
    expect(bilan(r, [point(20, { ancien: 49_500 }, 990)]).taux).toBeNull();
    expect(bilan(r, []).taux).toBeNull();
  });
  test('un relevé par jour, le premier, gardé le temps du calcul', () => {
    const matin = { ...releve([film('a', 100, 3)]), le: new Date(2026, 11, 28, 9).getTime() };
    const soir = { ...releve([film('a', 900, 3)]), le: new Date(2026, 11, 28, 21).getTime() };
    const vieux = { le: matin.le - 40 * JOUR, abonnes: 1, vues: {} };
    const points = ajouterPoint(ajouterPoint([vieux], matin), soir);
    // Remplacer le matin par le soir effacerait 800 vues du calcul.
    expect(points).toEqual([{ le: matin.le, abonnes: 1000, vues: { a: 100 } }]);
  });
});

describe('réponses de TikTok', () => {
  const lire = (v) => lireVideos({ videos: [{ id: '1', create_time: 1, ...v }] }).videos[0];
  test('un lien ne mène qu’à TikTok', () => {
    expect(lire({ share_url: 'https://www.tiktok.com/@tino/video/1' }).lien).toBe('https://www.tiktok.com/@tino/video/1');
    for (const share_url of [
      'javascript:alert(1)',
      'http://www.tiktok.com/x',
      'https://tiktok.com.pirate.example/',
      'https://faux-tiktok.com/',
      7,
    ])
      expect(lire({ share_url }).lien).toBeUndefined();
  });
  test('une mesure absente reste inconnue, une réponse méconnaissable arrête la lecture', () => {
    expect(lire({ title: ' Un\n titre ' })).toMatchObject({ titre: 'Un titre', vues: null, likes: null });
    expect(() => lireVideos({ videos: [{ id: '../1', create_time: 1 }] })).toThrow(/ne sait pas lire/);
    expect(() => lireProfil({ user: { open_id: 'moi' } })).toThrow(/ne sait pas lire/);
  });
});
