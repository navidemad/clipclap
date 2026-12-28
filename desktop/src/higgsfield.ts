import { setTimeout as attendre } from 'node:timers/promises';
import type {
  CodeErreur,
  DemandeMagi,
  Echec,
  EnvoiMagi,
  EtatHiggsfield,
  LigneCout,
  MoteurHiggsfield,
  PrixMagi,
  SuiviMagi,
  SuiviWan,
} from '../../src/lib/platform/contrat.ts';
import { coutsReels, identifier, lireReleve, type Releve, type TentativeVideo, type TraceDemande } from './couts.ts';
import type { Stockage } from './stockage.ts';

export const API_HIGGSFIELD = 'https://api.higgsfield.ai';
const ACCES = 'accesHiggsfield';
const DEMANDES = 'demandesHiggsfield';
const MODELES: Record<MoteurHiggsfield, { nom: string; chemin: string; resolutions: string[] }> = {
  // Le 1080p d'Happy Wan coûte deux fois plus cher et n'est pas proposé : le montage agrandit le 720p à la taille du film.
  wan: { nom: 'Happy Wan', chemin: '/alibaba/happy-wan', resolutions: ['480p', '720p'] },
  magi: { nom: 'Magi 2', chemin: '/sand/magi-2', resolutions: ['1080p'] },
};
function modeleConnu(m: unknown, definition: unknown) {
  if (m !== 'wan' && m !== 'magi') throw new Error('Modèle vidéo inconnu. Choisis-le dans Réglages → Vidéos.');
  const { nom, chemin, resolutions } = MODELES[m];
  // Magi 2 n'a que le 1080p. Pour Happy Wan, une définition devinée changerait le prix confirmé.
  const resolution = resolutions.length === 1 ? resolutions[0] : resolutions.find((r) => r === definition);
  if (!resolution) throw new Error(`Choisis la définition d’${nom} dans Réglages → Vidéos.`);
  return { nom, chemin, resolution };
}
// Higgsfield garde les vidéos 7 jours. Au-delà, l'adresse de suivi ne sert plus.
const CONSERVATION = 8 * 24 * 3600 * 1000;
const VIDEO_MAX = 512 * 1024 * 1024;
type Demandes = Record<string, TraceDemande>;
const injoignable = 'Higgsfield ne répond pas. Vérifie ta connexion Internet, puis réessaie.';
const dollars = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'USD' });

class ErreurHiggsfield extends Error {
  constructor(
    message: string,
    readonly code: CodeErreur,
  ) {
    super(message);
  }
}
const enEchec = (e: unknown): Echec => ({ message: (e as Error).message, code: e instanceof ErreurHiggsfield ? e.code : 'panne' });
const arrete: Echec = { message: 'Arrêté', code: 'panne' };

/** Refus dont le statut décide de la suite : rejouer, abandonner ou laisser récupérable. */
class Refus extends ErreurHiggsfield {
  constructor(
    readonly statut: number,
    readonly motif = '',
    /** Phrase d'Higgsfield, pour le terminal seulement. */
    readonly detail = '',
  ) {
    super(...refus(statut, motif || detail));
  }
}
/**
 * Tarif écrit en toutes lettres : « USD per second by resolution: 480p $0.05; 720p $0.10… ». Le Studio n'envoie aucune
 * vidéo, donc seules les secondes demandées comptent. Un montant ou un pourcentage de plus serait un supplément inconnu.
 */
function tarifDecrit(texte: unknown, duree: number, resolution: string) {
  if (typeof texte !== 'string' || !/\bUSD per second\b/i.test(texte) || !/\boutput seconds\b/i.test(texte)) return Number.NaN;
  const tarifs = [...texte.matchAll(/\b(\d+p) \$(\d+(?:\.\d+)?)(?![\d.]*\d)/g)];
  const voulus = tarifs.filter(([, r]) => r === resolution);
  if (voulus.length !== 1 || tarifs.length !== texte.split('$').length - 1 || texte.includes('%')) return Number.NaN;
  return Math.round(Number(voulus[0][2]) * duree * 10000) / 10000 || Number.NaN;
}
// Selon le modèle, l'estimation rend un montant (`usd`) ou son tarif en anglais. Toute autre forme est refusée : un prix ne se devine pas.
const prixLu = (reponse: unknown, duree: number, resolution: string) => {
  const { usd, pricing_description } = (reponse ?? {}) as { usd?: unknown; pricing_description?: unknown };
  const lisible = typeof usd === 'number' || (typeof usd === 'string' && /^\d+(\.\d+)?(e[+-]?\d+)?$/i.test(usd.trim()));
  const prix = lisible ? Number(usd) : usd === undefined ? tarifDecrit(pricing_description, duree, resolution) : Number.NaN;
  if (Number.isFinite(prix) && prix >= 0) return prix;
  const erreur = new Error(
    'Higgsfield a répondu, mais son prix est illisible. Aucune vidéo n’est lancée. Réessaie, puis mets ClipClap à jour.',
  );
  // Visible dans le terminal seulement, pour connaître la forme reçue.
  throw Object.assign(erreur, { reponse: JSON.stringify(reponse)?.slice(0, 1000) });
};
type Coffre = Pick<typeof import('electron').safeStorage, 'encryptStringAsync' | 'decryptStringAsync'>;

// Les messages d'Higgsfield ne remontent jamais à la page : ils peuvent changer, et l'utilisateur a besoin d'un remède.
function refus(statut: number, motif = ''): [string, CodeErreur] {
  if (statut === 401) return ['Higgsfield refuse cette clé. Vérifie-la dans la console Higgsfield, puis colle-la en entier.', 'cle'];
  if (motif === 'api_key_disabled')
    return ['Cette clé est désactivée chez Higgsfield. Réactive-la dans la console ou crée-en une autre.', 'cle'];
  if (motif === 'api_key_expired') return ['Cette clé a expiré chez Higgsfield. Crée-en une autre dans la console.', 'cle'];
  if (motif === 'model_unavailable')
    return [
      'Ta clé marche, mais Higgsfield n’ouvre pas ce modèle à ton compte. Magi 2 demande son offre Enterprise. Choisis Happy Wan dans Réglages → Vidéos.',
      'cle',
    ];
  // La clé est reconnue : une clé fausse donne 401. Le crédit et la clé peuvent être sur deux comptes différents.
  if (statut === 403)
    return [
      'Higgsfield reconnaît cette clé mais refuse la demande. Vérifie que ton crédit est sur le compte ou l’organisation où tu as créé la clé.',
      'cle',
    ];
  if (statut === 404 || statut === 423) return ['Ce modèle n’est pas ouvert à ton compte Higgsfield. Vérifie-le dans la console.', 'cle'];
  if (statut === 429) return ['Higgsfield reçoit trop de demandes. Réessaie dans une minute.', 'panne'];
  if (statut >= 500) return ['Higgsfield est indisponible. Réessaie dans quelques minutes.', 'panne'];
  return ['Higgsfield a refusé la demande. Mets ClipClap à jour, puis réessaie.', 'panne'];
}

export const IMAGE = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/;
/** Contrôles communs aux moteurs payants : rien de mal formé ne part, même si la page se trompe. */
export function verifierScene(d: Omit<DemandeMagi, 'modele'>, nom: string) {
  if (typeof d.prompt !== 'string' || !d.prompt.trim() || d.prompt.length > 15000)
    throw new Error('Écris la consigne vidéo de la scène, en 15 000 caractères au maximum.');
  if (!Number.isInteger(d.duree) || d.duree < 4 || d.duree > 30) throw new Error(`Choisis une durée de 4 à 30 secondes pour ${nom}.`);
  if (!Array.isArray(d.images) || !d.images.length || d.images.length > 10) throw new Error(`${nom} accepte de 1 à 10 images par scène.`);
  for (const image of d.images)
    if (typeof image !== 'string' || image.length > 40_000_000 || !IMAGE.test(image))
      throw new Error(`Une image de la scène n’est pas lisible par ${nom}. Remplace-la par un PNG, un JPEG ou un WebP.`);
}
function verifier(d: DemandeMagi) {
  if (!d || typeof d.id !== 'string' || !/^[\w-]{8,64}$/.test(d.id)) throw new Error('Demande Higgsfield invalide.');
  verifierScene(d, modeleConnu(d.modele, d.definition).nom);
  if (typeof d.prix !== 'number' || !(d.prix > 0)) throw new Error('Confirme le prix avant de lancer la vidéo.');
}

// La clé appartient à l'utilisateur et reste sur ce poste. Elle est absente des préférences exportables,
// des clés lisibles par la page et du journal. Seule la coquille contacte Higgsfield.
export class Higgsfield {
  private stockage: Stockage;
  private coffre: Coffre;
  private api: string;
  private attentes = new Map<string, AbortController>();
  /** Les essais accélèrent les pauses sans changer leur ordre. */
  rythme = 1;
  private carnet: Promise<void> = Promise.resolve();
  constructor(stockage: Stockage, coffre: Coffre, api = API_HIGGSFIELD) {
    this.stockage = stockage;
    this.coffre = coffre;
    this.api = api;
  }

  etat(): EtatHiggsfield {
    return { cle: typeof this.stockage.lire(ACCES)[ACCES] === 'string' };
  }

  // Une clé refusée ne remplace jamais celle qui fonctionne.
  async enregistrer(cle: unknown) {
    // Un en-tête HTTP n'accepte que l'ASCII visible, et « : » sépare l'identifiant du secret.
    if (typeof cle !== 'string' || !/^[!-9;-~]{1,512}:[!-9;-~]{1,512}$/.test(cle))
      throw new Error('Colle la clé complète, sous la forme identifiant:secret, sans espace.');
    // Happy Wan est ouvert à tous les comptes. Vérifier avec Magi 2 refusait une clé valable.
    await this.estimer(6, 'wan', '720p', cle);
    let chiffree: Buffer;
    try {
      chiffree = await this.coffre.encryptStringAsync(cle);
    } catch {
      throw new Error('Ton ordinateur n’a pas pu protéger la clé. Déverrouille ta session, puis réessaie.');
    }
    await this.stockage.ecrire({ [ACCES]: chiffree.toString('base64') });
  }

  oublier() {
    return this.stockage.retirer(ACCES);
  }

  /** Prix en dollars d'une vidéo de cette durée. L'estimation ne crée rien et ne coûte rien. */
  async estimer(duree: unknown, modele: unknown, definition: unknown, cle?: string) {
    const { nom, chemin, resolution } = modeleConnu(modele, definition);
    if (!Number.isInteger(duree) || (duree as number) < 4 || (duree as number) > 30)
      throw new Error(`Choisis une durée de 4 à 30 secondes pour ${nom}.`);
    const acces = cle ?? (await this.lireCle());
    // Le mode texte a le même prix à la seconde et n'exige aucune image en ligne.
    const reponse = await this.appeler(acces, `/estimate${chemin}/text-to-video`, 'POST', {
      prompt: 'Estimation',
      duration: duree,
      resolution,
      aspect_ratio: '9:16',
      generate_audio: true,
    });
    return prixLu(reponse, duree as number, resolution);
  }

  /** Le même prix pour la page, où l'échec doit garder son code. */
  async prix(duree: unknown, modele: unknown, definition: unknown): Promise<PrixMagi> {
    try {
      return { usd: await this.estimer(duree, modele, definition) };
    } catch (e) {
      // La réponse reçue reste dans le terminal, comme le ferait Electron.
      console.error(e);
      return enEchec(e);
    }
  }

  /**
   * Prépare tout ce qui est gratuit (images, prix), puis confie l'envoi facturé à `inscrire`,
   * qui ne l'exécute qu'une fois la tentative enregistrée par le moteur.
   */
  async creer(d: DemandeMagi, inscrire: (envoyer: () => Promise<boolean>) => Promise<void>): Promise<EnvoiMagi> {
    let cle: string;
    let corps: Record<string, unknown>;
    let usd: number;
    let chemin: string;
    const arret = new AbortController();
    try {
      verifier(d);
      const { resolution, ...modele } = modeleConnu(d.modele, d.definition);
      chemin = `${modele.chemin}/reference-to-video`;
      this.attentes.set(d.id, arret);
      cle = await this.lireCle();
      const image_urls: string[] = [];
      for (const image of d.images) {
        if (arret.signal.aborted) throw new Error('Arrêté');
        image_urls.push(await this.deposer(cle, image));
      }
      corps = {
        prompt: d.prompt,
        duration: d.duree,
        image_urls,
        resolution,
        aspect_ratio: '9:16',
        generate_audio: true,
      };
      usd = prixLu(await this.appeler(cle, `/estimate${chemin}`, 'POST', corps), d.duree, resolution);
      // Le prix affiché vient d'une estimation antérieure. L'utilisateur n'a accepté que ce montant.
      if (usd > d.prix + 0.0001)
        throw new Error(
          `Higgsfield demande maintenant ${dollars.format(usd)} au lieu de ${dollars.format(d.prix)}. Relance pour confirmer ce prix.`,
        );
    } catch (e) {
      return { etat: 'refusee', ...enEchec(e) };
    }
    let envoi: Promise<EnvoiMagi> | undefined;
    try {
      if (arret.signal.aborted) return { etat: 'refusee', ...arrete };
      await inscrire(async () => {
        // Dernier moment gratuit : un arrêt demandé pendant la préparation empêche le paiement.
        if (arret.signal.aborted) {
          envoi = Promise.resolve({ etat: 'refusee', ...arrete });
          return false;
        }
        this.attentes.delete(d.id);
        envoi = this.envoyer(cle, chemin, d, corps, usd);
        return (await envoi).etat === 'acceptee';
      });
    } catch (e) {
      // Sans départ confirmé par le moteur, rien n'a été envoyé.
      if (!envoi) return { etat: 'refusee', ...enEchec(e) };
    }
    return envoi ?? { etat: 'refusee', message: 'Demande non envoyée. Rouvre le film, puis réessaie.', code: 'panne' };
  }

  private async envoyer(cle: string, chemin: string, { id, modele }: DemandeMagi, corps: unknown, usd: number): Promise<EnvoiMagi> {
    const incertaine: EnvoiMagi = {
      etat: 'incertaine',
      message: 'Higgsfield n’a pas confirmé la vidéo. Cherche-la dans la console Higgsfield avant de relancer.',
      code: 'panne',
    };
    // Même identifiant et même corps : Higgsfield rend la demande d'origine sans la facturer deux fois.
    let doute = false;
    for (const pause of [2000, 6000, 0]) {
      try {
        const { status_url } = (await this.appeler(cle, chemin, 'POST', corps, { 'idempotency-key': id })) as { status_url?: unknown };
        if (typeof status_url !== 'string' || !this.deHiggsfield(status_url)) return incertaine;
        const le = Date.now();
        await this.noter((connues) => ({
          ...Object.fromEntries(Object.entries(connues).filter(([, x]) => x.le > le - CONSERVATION)),
          [id]: { suivi: status_url, le, modele, usd },
        }));
        return { etat: 'acceptee', usd };
      } catch (e) {
        // Un refus lisible arrive avant l'acceptation, sauf si un essai précédent est resté sans réponse.
        if (e instanceof Refus && e.statut < 500 && e.statut !== 409 && !doute) return { etat: 'refusee', ...enEchec(e) };
        doute = true;
        if (pause) await attendre(pause * this.rythme);
      }
    }
    return incertaine;
  }

  /** Attend la vidéo d'une demande déjà acceptée. N'envoie jamais de nouvelle génération. */
  async suivre(id: unknown, delai: unknown): Promise<SuiviMagi> {
    const demande = typeof id === 'string' ? this.demandes()[id] : undefined;
    if (!demande || typeof id !== 'string')
      return {
        etat: 'erreur',
        message: 'Demande Higgsfield inconnue sur cet ordinateur. Cherche la vidéo dans la console Higgsfield.',
        code: 'panne',
      };
    const suiviWan = demande.modele === 'wan' ? { lectures: 0 } : undefined;
    const resultat = await this.attendreVideo(id, demande, delai, suiviWan);
    return suiviWan ? { ...resultat, suiviWan } : resultat;
  }

  private async attendreVideo(id: string, demande: TraceDemande, delai: unknown, mesures?: SuiviWan): Promise<SuiviMagi> {
    const debut = performance.now();
    this.attentes.get(id)?.abort();
    const arret = new AbortController();
    this.attentes.set(id, arret);
    const fin = Date.now() + Math.min(Math.max(Number(delai) || 0, 0), 3600000);
    let pause = 2000;
    let panne: Echec | undefined;
    try {
      const cle = await this.lireCle();
      for (;;) {
        try {
          if (mesures) mesures.lectures++;
          const r = (await this.appeler(cle, demande.suivi, 'GET')) as { status?: unknown; video?: { url?: unknown } };
          panne = undefined;
          if (mesures) {
            const ms = Math.round(performance.now() - debut);
            if (r.status === 'queued') mesures.fileObserveeMs ??= ms;
            if (r.status === 'in_progress') mesures.traitementObserveMs ??= ms;
            if (r.status === 'completed') mesures.finObserveeMs ??= ms;
          }
          if (r.status === 'completed') {
            await this.finir(id, 'prete');
            const transfert = performance.now();
            const video = await this.telecharger(r.video?.url, arret.signal);
            if (mesures) mesures.telechargementMs = Math.round(performance.now() - transfert);
            return { etat: 'prete', video };
          }
          if (r.status === 'nsfw' || r.status === 'failed' || r.status === 'canceled') await this.finir(id, 'nulle');
          if (r.status === 'nsfw')
            return {
              etat: 'echec',
              message:
                'Higgsfield a refusé le contenu de cette scène, sans la facturer. Adoucis la consigne vidéo ou l’image, puis réessaie.',
              code: 'panne',
            };
          if (r.status === 'failed' || r.status === 'canceled')
            return {
              etat: 'echec',
              message: 'Higgsfield n’a pas réussi cette vidéo et ne la facture pas. Tu peux réessayer.',
              code: 'panne',
            };
        } catch (e) {
          // La vidéo continue chez Higgsfield : une coupure passagère ne doit pas arrêter l'attente.
          if (e instanceof Refus && e.statut < 500 && e.statut !== 429) return { etat: 'erreur', ...enEchec(e) };
          panne = enEchec(e);
        }
        if (arret.signal.aborted) return { etat: 'erreur', ...arrete };
        if (Date.now() + pause * this.rythme > fin)
          return {
            etat: 'attente',
            ...(panne ?? { message: 'Higgsfield prépare encore la vidéo. Réessaie dans quelques minutes.', code: 'panne' }),
          };
        await attendre(pause * this.rythme, undefined, { signal: arret.signal }).catch(() => {});
        pause = Math.min(pause * 1.5, 10000);
      }
    } catch (e) {
      return { etat: 'erreur', ...enEchec(e) };
    } finally {
      if (this.attentes.get(id) === arret) this.attentes.delete(id);
    }
  }

  lacher(id: unknown) {
    if (typeof id === 'string') this.attentes.get(id)?.abort();
  }

  /**
   * Coût réel de vidéos déjà reçues, promotion déduite, dans l'ordre des lignes. `null` : Higgsfield ne l'a pas encore publié
   * ou le relevé ne permet pas de le savoir. L'estimation, elle, ignore les promotions. Cette lecture ne génère rien.
   */
  async couts(lignes: unknown, lireTentatives: () => Promise<TentativeVideo[]>): Promise<(number | null)[]> {
    if (
      !Array.isArray(lignes) ||
      lignes.length > 1000 ||
      !lignes.every(
        (l: LigneCout) =>
          l &&
          (l.id === undefined || typeof l.id === 'string') &&
          typeof l.sortie === 'string' &&
          /^video:\d+$/.test(l.sortie) &&
          Object.hasOwn(MODELES, l.moteur) &&
          l.usd > 0,
      )
    )
      throw new Error('Demande de coût invalide.');
    const traces = this.demandes();
    const ids = identifier(lignes, lignes.some((l: LigneCout) => !l.id) ? await lireTentatives() : []);
    const dates = ids.flatMap((id) => (id && Object.hasOwn(traces, id) ? [traces[id].le] : []));
    // Au-delà de quelques jours, la trace locale est effacée : inutile d'interroger Higgsfield.
    if (!dates.length || !this.etat().cle) return lignes.map(() => null);
    try {
      const jour = 24 * 3600 * 1000;
      const cle = await this.lireCle();
      const releve: Releve[] = [];
      for (let page = 1, reste = true; reste && page <= 5; page++) {
        const demande = new URLSearchParams({
          start: new Date(Math.floor(Math.min(...dates) / jour) * jour).toISOString(),
          end: new Date((Math.floor(Math.max(...dates) / jour) + 1) * jour).toISOString(),
          timeframe: 'hour',
          expand: 'time_series',
          limit: '100',
          page: String(page),
        });
        const reponse = await this.appeler(cle, `/models/usage?${demande}`, 'GET');
        releve.push(...lireReleve(reponse));
        reste = Number((reponse as { total?: unknown }).total) > page * 100;
      }
      return coutsReels(lignes, ids, traces, releve, { wan: MODELES.wan.chemin, magi: MODELES.magi.chemin });
    } catch (e) {
      // Le prix accepté reste affiché, et la prochaine ouverture du film réessaie.
      console.error(e);
      return lignes.map(() => null);
    }
  }

  private demandes() {
    return (this.stockage.lire(DEMANDES)[DEMANDES] ?? {}) as Demandes;
  }
  // Trois vidéos peuvent avancer ensemble. Une écriture partie d'une lecture ancienne effacerait l'adresse d'une vidéo payée.
  private noter(modifier: (connues: Demandes) => Demandes) {
    const ecriture = this.carnet.then(() => this.stockage.ecrire({ [DEMANDES]: modifier(this.demandes()) }));
    this.carnet = ecriture.catch(() => {});
    return ecriture;
  }
  /** Retient l'issue pour le calcul du coût. Un disque plein ne doit pas faire perdre la vidéo. */
  private finir(id: string, fin: TraceDemande['fin']) {
    return this.noter((connues) => (connues[id] ? { ...connues, [id]: { ...connues[id], fin } } : connues)).catch(() => {});
  }

  // La clé accompagne le suivi : elle ne doit partir que chez Higgsfield.
  private deHiggsfield(adresse: string) {
    const url = URL.canParse(adresse) ? new URL(adresse) : undefined;
    return !!url && (url.origin === new URL(this.api).origin || (url.protocol === 'https:' && url.hostname.endsWith('.higgsfield.ai')));
  }
  private publique(adresse: unknown): adresse is string {
    if (typeof adresse !== 'string' || !URL.canParse(adresse)) return false;
    // Le faux serveur des essais répond en HTTP sur sa propre adresse.
    return new URL(adresse).protocol === 'https:' || new URL(adresse).origin === new URL(this.api).origin;
  }

  private async deposer(cle: string, image: string) {
    const [, type, donnees] = image.match(IMAGE) as RegExpMatchArray;
    const d = (await this.appeler(cle, '/files/generate-upload-url', 'POST', { content_type: type })) as {
      public_url?: unknown;
      upload_url?: unknown;
      upload_headers?: Record<string, string>;
    };
    if (!this.publique(d.public_url) || !this.publique(d.upload_url)) throw new Refus(400);
    // `Content-Type` arrive en majuscules. Dans un objet simple, il s'ajouterait au nôtre et la signature serait refusée.
    const headers = new Headers(d.upload_headers);
    headers.set('content-type', type);
    // L'adresse de dépôt est déjà signée. Sans la clé, un autre hébergeur ne l'apprend pas.
    const res = await fetch(d.upload_url, {
      method: 'PUT',
      headers,
      body: Buffer.from(donnees, 'base64'),
      redirect: 'error',
      signal: AbortSignal.timeout(120000),
    }).catch(() => undefined);
    if (!res?.ok) throw new Error('Envoi des images à Higgsfield interrompu. Vérifie ta connexion Internet, puis réessaie.');
    return d.public_url;
  }

  private async telecharger(adresse: unknown, arret: AbortSignal) {
    const interrompu = new Error('Téléchargement de la vidéo interrompu. Récupère-la de nouveau, sans nouvelle génération.');
    if (!this.publique(adresse)) throw interrompu;
    const res = await fetch(adresse, { signal: AbortSignal.any([arret, AbortSignal.timeout(300000)]) }).catch(() => undefined);
    if (!res?.ok || Number(res.headers.get('content-length')) > VIDEO_MAX) throw interrompu;
    return res
      .arrayBuffer()
      .then((b) => new Uint8Array(b))
      .catch(() => {
        throw interrompu;
      });
  }

  private async lireCle() {
    const chiffree = this.stockage.lire(ACCES)[ACCES];
    if (typeof chiffree !== 'string') throw new ErreurHiggsfield('Ajoute ta clé Higgsfield dans Comptes.', 'cle_absente');
    try {
      const { result, shouldReEncrypt } = await this.coffre.decryptStringAsync(Buffer.from(chiffree, 'base64'));
      if (shouldReEncrypt) await this.stockage.ecrire({ [ACCES]: (await this.coffre.encryptStringAsync(result)).toString('base64') });
      return result;
    } catch {
      throw new ErreurHiggsfield('Clé Higgsfield illisible sur cet ordinateur. Colle-la de nouveau dans Comptes.', 'cle');
    }
  }

  private async appeler(cle: string, chemin: string, method: 'GET' | 'POST', corps?: unknown, entetes: Record<string, string> = {}) {
    let res: Response;
    try {
      // Une redirection enverrait la clé à un autre serveur.
      res = await fetch(new URL(chemin, this.api).href, {
        method,
        headers: { authorization: `Key ${cle}`, ...(corps !== undefined && { 'content-type': 'application/json' }), ...entetes },
        body: corps === undefined ? undefined : JSON.stringify(corps),
        redirect: 'error',
        signal: AbortSignal.timeout(20000),
      });
    } catch {
      throw new Error(injoignable);
    }
    if (!res.ok) {
      const corps = (await res.json().catch(() => ({}))) as { code?: unknown; detail?: unknown } | null;
      const interne = corps?.detail as { code?: unknown; message?: unknown } | undefined;
      // Ce texte s'affiche dans le terminal : aucune partie de la clé ne doit y passer.
      const secret = cle.slice(cle.indexOf(':') + 1);
      const texte = (v: unknown) => (typeof v === 'string' ? v.replaceAll(secret, '…').slice(0, 200) : '');
      throw new Refus(res.status, texte(corps?.code ?? interne?.code), texte(interne?.message ?? corps?.detail));
    }
    return res.json().catch(() => ({}));
  }
}
