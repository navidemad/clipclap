// Statistiques du compte TikTok du créateur, avec sa propre clé développeur (Login Kit Desktop et Display API).
// ClipClap lit, il ne publie rien. La clé, le secret et les jetons restent dans ce processus, chiffrés sur le disque.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { ajouterPoint, bilan, lireProfil, lireVideos, type PointTikTok } from '../../src/lib/compteTikTok.ts';
import type { EtatTikTok, ReleveTikTok, VideoTikTok } from '../../src/lib/platform/tiktok.ts';
import type { Stockage } from './stockage.ts';

const AUTORISATION = 'https://www.tiktok.com/v2/auth/authorize/';
const API = 'https://open.tiktokapis.com';
/** Le strict nécessaire : nom, compteurs du compte, vidéos publiques. Aucun droit de publier. */
const DROITS = ['user.info.basic', 'user.info.stats', 'video.list'];
const ATTENTE = 10 * 60_000;
/** 20 vidéos par page : 1 000 vidéos suffisent, et une réponse sans fin ne bloque pas l'app. */
const PAGES = 50;
const CHAMPS_VIDEO = 'id,create_time,title,video_description,share_url,duration,view_count,like_count,comment_count,share_count';

type Coffre = Pick<typeof import('electron').safeStorage, 'encryptStringAsync' | 'decryptStringAsync'>;
type Jetons = { acces: string; fin: number; renouvellement: string };
type Acces = { cle: string; secret: string; jetons?: Jetons };
type Suivi = { compte: string; releve: ReleveTikTok; points: PointTikTok[] };

const INJOIGNABLE = 'TikTok ne répond pas. Vérifie ta connexion Internet, puis réessaie.';
const PHRASES: Record<string, string> = {
  invalid_client: 'TikTok refuse cette clé. Recopie la « Client key » et le « Client secret » de ta sandbox, puis reconnecte ton compte.',
  invalid_grant: 'TikTok a mis fin à la connexion. Reconnecte ton compte.',
  access_denied: 'Accès refusé sur la page de TikTok. Recommence, puis accepte les autorisations demandées.',
  invalid_scope:
    'Ta clé n’ouvre pas les statistiques. Ajoute user.info.stats et video.list dans la partie « Scopes » de ta sandbox, puis réessaie.',
  rate_limit_exceeded: 'TikTok reçoit trop de demandes. Réessaie dans quelques minutes.',
  indisponible: 'TikTok est indisponible. Réessaie dans quelques minutes.',
};
const SYNONYMES: Record<string, string> = {
  unauthorized_client: 'invalid_client',
  scope_not_authorized: 'invalid_scope',
  scope_permission_missed: 'invalid_scope',
  server_error: 'indisponible',
  temporarily_unavailable: 'indisponible',
  internal_error: 'indisponible',
};
/** Le texte de TikTok ne remonte jamais à la page : seul son code choisit la phrase. */
class RefusTikTok extends Error {
  readonly code: string;
  constructor(
    recu: string,
    /** Explication de TikTok, pour le terminal seulement. */
    readonly detail = '',
  ) {
    const code = SYNONYMES[recu] ?? recu;
    super(PHRASES[code] ?? 'TikTok a refusé la demande. Réessaie, puis mets ClipClap à jour.');
    this.code = code;
  }
}

const NONCE = '__NONCE__';
const page = (titre: string, texte: string) => `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${titre}</title>
<style nonce="${NONCE}">body{margin:0;min-height:100vh;display:grid;place-content:center;gap:12px;padding:24px;text-align:center;background:#0a0911;color:#f4f2ff;font:17px/1.5 system-ui,sans-serif}h1{margin:0;font-size:22px}p{margin:0;color:#c5c0dc}</style>
</head><body><h1>${titre}</h1><p>${texte}</p></body></html>`;
const PAGE_RECUE = page('Réponse reçue', 'Tu peux fermer cet onglet et revenir dans ClipClap.');
const PAGE_INCONNUE = page(
  'Connexion introuvable',
  'Cette page ne correspond à aucune demande en cours. Relance la connexion depuis ClipClap.',
);

const egal = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export class CompteTikTok {
  private attente?: () => void;
  private lecture?: Promise<EtatTikTok>;
  private file: Promise<unknown> = Promise.resolve();

  constructor(
    /** Fichier à part des réglages : la page ne peut pas le lire, et il n'entre dans aucune sauvegarde. */
    private readonly stockage: Stockage,
    private readonly coffre: Coffre,
    private readonly ouvrir: (url: string) => Promise<void>,
    private readonly revenir: () => void = () => {},
    private readonly api = API,
  ) {}

  /** Ne déchiffre rien : l'écran s'ouvre sans toucher au trousseau. */
  etat(): EtatTikTok {
    const { acces, connecte, suivi } = this.stockage.lire(['acces', 'connecte', 'suivi']) as {
      acces?: string;
      connecte?: boolean;
      suivi?: Suivi;
    };
    return {
      cle: typeof acces === 'string',
      connecte: typeof acces === 'string' && connecte === true,
      ...(suivi && { releve: suivi.releve, bilan: bilan(suivi.releve, suivi.points) }),
    };
  }

  async connecter(cle?: unknown, secret?: unknown): Promise<EtatTikTok> {
    const nouvelle = cle !== undefined || secret !== undefined;
    if (nouvelle && ![cle, secret].every((v) => typeof v === 'string' && /^[\w-]{8,128}$/.test(v)))
      throw new Error('Colle la « Client key » et le « Client secret » en entier, sans espace.');
    this.annuler();
    const acces: Acces = nouvelle ? { cle: cle as string, secret: secret as string } : await this.lireAcces();
    const { code, redirection, verifieur } = await this.autoriser(acces.cle);
    this.revenir();
    await this.enSerie(async () => {
      const recu = await this.demanderJetons(acces, {
        grant_type: 'authorization_code',
        code,
        redirect_uri: redirection,
        code_verifier: verifieur,
      });
      // Chaque autorisation peut être décochée sur la page de TikTok.
      if (!DROITS.every((d) => recu.droits.includes(d))) {
        await this.revoquer(acces, recu.jetons.acces);
        throw new RefusTikTok('access_denied');
      }
      // Les relevés d'un autre compte fausseraient tous les calculs.
      const { suivi } = this.stockage.lire('suivi') as { suivi?: Suivi };
      if (suivi && suivi.compte !== recu.compte) await this.stockage.retirer('suivi');
      await this.garder({ ...acces, jetons: recu.jetons });
    });
    return this.relever();
  }

  annuler() {
    this.attente?.();
  }

  /** Deux demandes proches partagent la même lecture. */
  relever(): Promise<EtatTikTok> {
    this.lecture ??= this.enSerie(() => this.lireCompte()).finally(() => {
      this.lecture = undefined;
    });
    return this.lecture;
  }

  async oublier() {
    this.annuler();
    return this.enSerie(async () => {
      const acces = await this.lireAcces().catch(() => undefined);
      // D'abord ce poste : une panne de réseau ne doit pas y laisser l'accès.
      await this.stockage.retirer(['acces', 'connecte', 'suivi']);
      return { revoque: !acces?.jetons || (await this.revoquer(acces, acces.jetons.acces)) };
    });
  }

  /** Un renouvellement remplace le jeton précédent : deux opérations mêlées perdraient l'accès. */
  private enSerie<T>(f: () => Promise<T>): Promise<T> {
    const suite = this.file.then(f);
    this.file = suite.catch(() => {});
    return suite;
  }

  /** Attend le retour de TikTok sur une adresse de cet ordinateur, ouverte le temps de la connexion. */
  private async autoriser(cle: string) {
    const etat = randomBytes(32).toString('base64url');
    const verifieur = randomBytes(48).toString('base64url');
    let hote = '';
    let recevoir: (code: string) => void = () => {};
    let refuser: (e: Error) => void = () => {};
    const reponse = new Promise<string>((ok, non) => {
      recevoir = ok;
      refuser = non;
    });
    // Un arrêt pendant l'ouverture du navigateur arrive avant que quelqu'un n'écoute cette réponse.
    reponse.catch(() => {});
    const serveur: Server = createServer((req, res) => {
      const nonce = randomBytes(16).toString('base64');
      const url = URL.parse(req.url ?? '', `http://${hote}`);
      const valeur = (nom: string) => url?.searchParams.get(nom) ?? '';
      // L'hôte exact écarte un site ouvert ailleurs, `state` une réponse que ClipClap n'a pas demandée.
      const attendue = req.method === 'GET' && req.headers.host === hote && url?.pathname === '/callback/' && egal(valeur('state'), etat);
      res.writeHead(attendue ? 200 : 404, {
        'content-type': 'text/html; charset=utf-8',
        'content-security-policy': `default-src 'none'; style-src 'nonce-${nonce}'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
        'referrer-policy': 'no-referrer',
        'cache-control': 'no-store',
        connection: 'close',
      });
      // Le serveur se ferme dès la réponse reçue : la page doit d'abord être partie, ou l'onglet déjà fermé.
      if (attendue)
        res.once('close', () => {
          if (valeur('code')) recevoir(valeur('code'));
          else refuser(new RefusTikTok(valeur('error') || 'access_denied'));
        });
      res.end((attendue ? PAGE_RECUE : PAGE_INCONNUE).replace(NONCE, nonce));
    });
    const minuterie = setTimeout(
      () =>
        refuser(
          new Error(
            'Aucune réponse de TikTok après 10 minutes. Si sa page montrait une erreur, vérifie l’adresse de redirection et ton compte dans la sandbox, puis réessaie.',
          ),
        ),
      ATTENTE,
    );
    const annuler = () => refuser(new Error('Connexion annulée.'));
    this.attente = annuler;
    try {
      await new Promise<void>((ok, non) => serveur.once('error', non).listen(0, '127.0.0.1', ok)).catch(() => {
        throw new Error('ClipClap n’a pas pu préparer la connexion. Redémarre-le, puis réessaie.');
      });
      hote = `127.0.0.1:${(serveur.address() as AddressInfo).port}`;
      const redirection = `http://${hote}/callback/`;
      const url = new URL(AUTORISATION);
      url.search = new URLSearchParams({
        client_key: cle,
        response_type: 'code',
        scope: DROITS.join(','),
        redirect_uri: redirection,
        state: etat,
        // TikTok demande l'empreinte en hexadécimal, et non en base64url comme la norme.
        code_challenge: createHash('sha256').update(verifieur).digest('hex'),
        code_challenge_method: 'S256',
      }).toString();
      await this.ouvrir(url.href).catch(() => {
        throw new Error('Navigateur impossible à ouvrir. Choisis un navigateur par défaut, puis réessaie.');
      });
      return { code: await reponse, redirection, verifieur };
    } finally {
      clearTimeout(minuterie);
      if (this.attente === annuler) this.attente = undefined;
      serveur.close();
      serveur.closeAllConnections();
    }
  }

  private async lireCompte(): Promise<EtatTikTok> {
    if (!this.etat().connecte) return this.etat();
    const acces = await this.lireAcces();
    const profil = lireProfil(await this.appeler(acces, 'GET', '/v2/user/info/?fields=open_id,display_name,follower_count'));
    const videos = new Map<string, VideoTikTok>();
    let suite: number | undefined;
    for (let n = 0; n < PAGES; n++) {
      const recu = lireVideos(
        await this.appeler(acces, 'POST', `/v2/video/list/?fields=${CHAMPS_VIDEO}`, { max_count: 20, ...(suite && { cursor: suite }) }),
      );
      // Une vidéo publiée pendant la lecture décale les pages : la même peut revenir.
      for (const v of recu.videos) videos.set(v.id, v);
      suite = recu.suite;
      if (suite === undefined) break;
    }
    const releve: ReleveTikTok = {
      le: Date.now(),
      nom: profil.nom,
      abonnes: profil.abonnes,
      videos: [...videos.values()],
      ...(suite !== undefined && { partiel: true }),
    };
    const { suivi } = this.stockage.lire('suivi') as { suivi?: Suivi };
    const passes = suivi?.compte === profil.compte ? suivi.points : [];
    await this.stockage.ecrire({ suivi: { compte: profil.compte, releve, points: ajouterPoint(passes, releve) } satisfies Suivi });
    return this.etat();
  }

  /** `acces` est mis à jour sur place : la suite de la lecture reprend avec le jeton renouvelé. */
  private async appeler(acces: Acces, method: 'GET' | 'POST', chemin: string, corps?: unknown): Promise<unknown> {
    for (let essai = 0; ; essai++) {
      if (!acces.jetons || essai || acces.jetons.fin <= Date.now()) await this.renouveler(acces);
      const recu = await this.joindre(chemin, {
        method,
        headers: { authorization: `Bearer ${acces.jetons?.acces}`, ...(corps !== undefined && { 'content-type': 'application/json' }) },
        body: corps === undefined ? undefined : JSON.stringify(corps),
      });
      const { code } = (recu.error ?? {}) as { code?: unknown };
      if (code === 'ok') return recu.data;
      if (code === 'access_token_invalid' && !essai) continue;
      throw new RefusTikTok(String(code));
    }
  }

  private async renouveler(acces: Acces) {
    try {
      if (!acces.jetons) throw new RefusTikTok('invalid_grant');
      acces.jetons = (await this.demanderJetons(acces, { grant_type: 'refresh_token', refresh_token: acces.jetons.renouvellement })).jetons;
    } catch (e) {
      // Seul un refus met fin à l'accès. Une coupure de réseau le laisse intact pour le prochain relevé.
      if (e instanceof RefusTikTok && ['invalid_grant', 'invalid_client'].includes(e.code)) await this.stockage.ecrire({ connecte: false });
      throw e;
    }
    // L'ancien jeton de renouvellement ne marche déjà plus : le nouveau s'enregistre avant tout autre appel.
    await this.garder(acces);
  }

  private async demanderJetons(acces: Acces, champs: Record<string, string>) {
    const r = await this.envoyer('/v2/oauth/token/', acces, champs);
    // Le détail reste dans le terminal, sans le secret : plusieurs causes partagent le même code.
    if (typeof r.error === 'string' && r.error)
      throw new RefusTikTok(
        r.error,
        String(r.error_description ?? '')
          .replaceAll(acces.secret, '…')
          .slice(0, 200),
      );
    const { access_token, refresh_token, expires_in, open_id, scope } = r;
    if (![access_token, refresh_token, open_id, scope].every((v) => typeof v === 'string' && v) || !(Number(expires_in) > 0))
      throw new RefusTikTok('illisible');
    return {
      // Une minute de marge : un jeton ne doit pas expirer entre ce contrôle et la réponse.
      jetons: {
        acces: access_token as string,
        renouvellement: refresh_token as string,
        fin: Date.now() + Number(expires_in) * 1000 - 60_000,
      },
      compte: open_id as string,
      droits: (scope as string).split(',').map((d) => d.trim()),
    };
  }

  private async revoquer(acces: Acces, token: string) {
    try {
      return !(await this.envoyer('/v2/oauth/revoke/', acces, { token })).error;
    } catch {
      return false;
    }
  }

  private envoyer(chemin: string, acces: Acces, champs: Record<string, string>) {
    return this.joindre(chemin, {
      method: 'POST',
      // `fetch` ajouterait « ;charset=UTF-8 », et TikTok refuse alors toute la demande (« parameters are malformed »).
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_key: acces.cle, client_secret: acces.secret, ...champs }).toString(),
    });
  }

  private async joindre(chemin: string, options: RequestInit): Promise<Record<string, unknown>> {
    let res: Response;
    let texte: string;
    try {
      // Une redirection enverrait la clé ou le jeton à un autre serveur.
      res = await fetch(new URL(chemin, this.api), { ...options, redirect: 'error', signal: AbortSignal.timeout(20_000) });
      texte = await res.text();
    } catch {
      throw new Error(INJOIGNABLE);
    }
    try {
      const recu = texte.trim() ? JSON.parse(texte) : {};
      if (recu && typeof recu === 'object' && !Array.isArray(recu) && (res.ok || recu.error)) return recu;
    } catch {}
    throw new RefusTikTok(res.status === 429 ? 'rate_limit_exceeded' : res.status >= 500 ? 'indisponible' : 'illisible');
  }

  private async garder(acces: Acces) {
    let chiffre: Buffer;
    try {
      chiffre = await this.coffre.encryptStringAsync(JSON.stringify(acces));
    } catch {
      throw new Error('Ton ordinateur n’a pas pu protéger l’accès à TikTok. Déverrouille ta session, puis réessaie.');
    }
    await this.stockage.ecrire({ acces: chiffre.toString('base64'), connecte: true });
  }

  private async lireAcces(): Promise<Acces> {
    const { acces } = this.stockage.lire('acces');
    if (typeof acces !== 'string') throw new Error('Colle d’abord ta clé TikTok.');
    try {
      const { result } = await this.coffre.decryptStringAsync(Buffer.from(acces, 'base64'));
      return JSON.parse(result) as Acces;
    } catch {
      throw new Error('Accès TikTok illisible sur cet ordinateur. Déconnecte ton compte, puis colle de nouveau ta clé.');
    }
  }
}
