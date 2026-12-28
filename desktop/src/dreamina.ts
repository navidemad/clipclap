// Seedance par l'outil officiel de Dreamina, `dreamina-canvas`. Le créateur se connecte dans son navigateur : ClipClap ne voit
// ni son mot de passe ni son jeton, que l'outil range dans le trousseau du système. Chaque vidéo se paie en crédits, et
// c'est Dreamina qui refuse de dépasser le plafond accepté. Contrat lu dans l'outil 1.6.0 (`schema`), voir `.agents/rules/acp.md`.
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as attendre } from 'node:timers/promises';
import { crc32, deflateSync } from 'node:zlib';
import type {
  CodeErreur,
  CompteDreamina,
  DemandeSeedance,
  Echec,
  EnvoiSeedance,
  PrixSeedance,
  SuiviMagi,
} from '../../src/lib/platform/contrat.ts';
import { montantValide } from '../../src/lib/platform/travaux.ts';
import { IMAGE, verifierScene } from './higgsfield.ts';
import type { Fichier } from './index-signe.ts';
import { recuperer } from './mise-a-jour.ts';
import type { Stockage } from './stockage.ts';
import { ligneCommande, ligneOutil } from './trace-dreamina.ts';

/**
 * Version épinglée. Dreamina ne publie pas d'empreinte : celles-ci ont été relevées le 28 décembre 2026 sur les fichiers du site
 * officiel, signés par ByteDance (et notarisé pour le Mac). Un fichier différent n'est jamais lancé.
 */
export const OUTIL_DREAMINA: { version: string; source: string; fichiers: Record<string, Fichier> } = {
  version: '1.6.0',
  source: 'https://dreamina.capcut.com/canvas-cli/install/1_6_0_625649342',
  fichiers: {
    'darwin-arm64': {
      nom: 'dreamina-canvas_darwin_arm64',
      taille: 35957376,
      sha256: '720576d7f30fdf6849d1f8f271083119e7ba23d3d1eca42b8cfffc9fb0ea533c',
    },
    'win32-x64': {
      nom: 'dreamina-canvas_windows_amd64.exe',
      taille: 37568304,
      sha256: '7f1f338e4472849915724ffc5b4eb3240014add2f6511b118e90d3fc505107a8',
    },
  },
};
const MODELE = 'seedance_2.5';
const NOM = 'Seedance';
const ESPACE = 'espaceDreamina';
const DEMANDES = 'demandesDreamina';
const CONSERVATION = 30 * 24 * 3600 * 1000;
const TRAVAIL = 'travail-';
const VIDEO_MAX = 512 * 1024 * 1024;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

type Objet = Record<string, unknown>;
/** Réponse de l'outil. `sortie` est son code de fin, le seul repère stable avec `erreur.code` et `erreur.reason`. */
type Reponse = { sortie: number | 'coupe'; donnees: Objet; erreur?: Objet; partiel: Objet };
/** Canevas de l'app chez Dreamina, propre à un compte. `devis` garde un brouillon par durée et définition, relu à chaque prix. */
type Espace = { compte: string; projet: string; image: string; devis: Record<string, string> };
/** `close` : vidéo reçue ou ratée. Seule une trace close s'efface avec le temps, une vidéo payée et jamais récupérée garde la sienne. */
type Trace = { projet: string; compte: string; le: number; credits: number; close?: true };

class ErreurDreamina extends Error {
  constructor(
    message: string,
    readonly code: CodeErreur,
    /** Le service a répondu par un refus sans cause connue : le canevas gardé n'existe peut-être plus. */
    readonly inexplique = false,
  ) {
    super(message);
  }
}
const illisible = () =>
  new ErreurDreamina('Dreamina a répondu, mais sa réponse est illisible. Mets ClipClap à jour, puis réessaie.', 'panne');
const DISQUE = 'Ton disque refuse l’écriture. Libère de la place, puis réessaie.';
/** Une erreur du système (`syscall`) est en anglais et cite un chemin : le créateur lit ce qu'il peut faire. */
const enEchec = (e: unknown): Echec => ({
  message: (e as NodeJS.ErrnoException).syscall ? DISQUE : (e as Error).message,
  code: e instanceof ErreurDreamina ? e.code : 'panne',
});
const arrete: Echec = { message: 'Arrêté', code: 'panne' };
const objet = (v: unknown): Objet => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Objet) : {});
const liste = (v: unknown): Objet[] => (Array.isArray(v) ? v.map(objet) : []);
const lireJson = (texte: string): Objet => {
  try {
    return objet(JSON.parse(texte));
  } catch {
    return {};
  }
};
const etatDe = (v: unknown) => String(v ?? '').toLowerCase();

/** Phrase et remède d'un refus. Le texte de Dreamina ne remonte pas à la page : il est en anglais et peut changer. */
function refus({ sortie, erreur = {} }: Reponse): ErreurDreamina {
  const raison = String(erreur.reason ?? '');
  if (sortie === 11) return new ErreurDreamina('Relie ton compte Dreamina dans Comptes, puis réessaie.', 'connexion');
  // Le plafond est le devis affiché juste avant. S'il est dépassé, le prix a bougé entre les deux.
  if (sortie === 10) return new ErreurDreamina('Dreamina a changé son prix pendant l’envoi. Relance pour voir le nouveau prix.', 'panne');
  if (erreur.clientUpgrade)
    return new ErreurDreamina('Dreamina demande une version plus récente de son outil. Mets ClipClap à jour.', 'liaison');
  if (raison.endsWith('vip_membership_required') || raison === 'generation_vip_required' || erreur.code === 10000 || erreur.code === 5006)
    return new ErreurDreamina('Ton offre Dreamina n’ouvre pas Seedance à ClipClap. Vérifie ton abonnement sur Dreamina.', 'abonnement');
  if (raison.startsWith('credential_store'))
    return new ErreurDreamina(
      'Ton ordinateur n’a pas laissé Dreamina lire ta connexion. Déverrouille ta session, puis réessaie.',
      'liaison',
    );
  if (/^(dns_|network_)/.test(raison))
    return new ErreurDreamina('Dreamina ne répond pas. Vérifie ta connexion Internet, puis réessaie.', 'panne');
  if (sortie === 13)
    return new ErreurDreamina('Dreamina refuse cette demande pour ton compte. Vérifie ses droits sur Dreamina.', 'abonnement');
  if (sortie === 'coupe') return new ErreurDreamina('L’outil Dreamina ne répond pas. Réessaie dans une minute.', 'liaison');
  return new ErreurDreamina('Dreamina a refusé la demande. Réessaie dans quelques minutes.', 'panne', typeof erreur.code === 'number');
}

/** Image grise en 9:16. Un devis exige une référence, et son prix doit être celui d'une vraie scène, qui en a toujours une. */
export function imageNeutre(largeur = 720, hauteur = 1280) {
  const bloc = (type: string, corps: Buffer) => {
    const contenu = Buffer.concat([Buffer.from(type), corps]);
    const cadre = Buffer.alloc(8);
    cadre.writeUInt32BE(corps.length, 0);
    cadre.writeUInt32BE(crc32(contenu), 4);
    return Buffer.concat([cadre.subarray(0, 4), contenu, cadre.subarray(4)]);
  };
  const entete = Buffer.alloc(13);
  entete.writeUInt32BE(largeur, 0);
  entete.writeUInt32BE(hauteur, 4);
  entete.set([8, 2], 8);
  // Une ligne PNG commence par l'octet de son filtre, ici 0.
  const ligne = Buffer.alloc(1 + largeur * 3, 128);
  ligne[0] = 0;
  const pixels = deflateSync(Buffer.concat(Array.from({ length: hauteur }, () => ligne)));
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), bloc('IHDR', entete), bloc('IDAT', pixels), bloc('IEND', Buffer.alloc(0))]);
}

/**
 * Les repères `@Image1` de la consigne deviennent ceux de Dreamina. Une accolade du texte devient une parenthèse : l'échapper ne suffit
 * pas, car « {{{ » ou « {@Image1} » formerait quand même un repère.
 */
export const consigneDreamina = (prompt: string, images: string[]) =>
  prompt
    .replaceAll('{', '(')
    .replaceAll('}', ')')
    .replace(/@Image(\d+)\b/g, (repere, n) => (images[n - 1] ? `{{res:${images[n - 1]}}}` : repere));

export class Dreamina {
  /** Les essais accélèrent les pauses sans changer leur ordre. */
  rythme = 1;
  private attentes = new Map<string, AbortController>();
  private connexion?: AbortController;
  private fermeture = new AbortController();
  private pret?: Promise<string[]>;
  private modele?: Promise<Objet | undefined>;
  private carnet: Promise<unknown> = Promise.resolve();
  private preparation: Promise<unknown> = Promise.resolve();

  constructor(
    private stockage: Pick<Stockage, 'lire' | 'ecrire' | 'retirer'>,
    private r: {
      /** Dossier de l'outil et de ses fichiers de travail, dans les données de l'app. */
      dossier: string;
      cible: string;
      ouvrir: (url: string) => unknown;
      fetch?: typeof fetch;
      /** Une ligne par commande, pour le rapport de Debug (`trace-dreamina.ts`). */
      journal?: (ligne: string) => void;
      /** Essais : faux outil, avec son programme. Rien n'est téléchargé et rien ne peut être payé. */
      essai?: string[];
    },
  ) {
    // Un arrêt brutal pendant un envoi laisse des images de scène dans un dossier de travail.
    if (existsSync(r.dossier))
      for (const nom of readdirSync(r.dossier)) if (nom.startsWith(TRAVAIL)) rmSync(join(r.dossier, nom), { recursive: true, force: true });
  }

  /* ---------- outil et compte ---------- */
  private get chemin() {
    const fichier = OUTIL_DREAMINA.fichiers[this.r.cible];
    return fichier && join(this.r.dossier, OUTIL_DREAMINA.version, fichier.nom);
  }
  private get installe() {
    return !!this.r.essai || (!!this.chemin && existsSync(this.chemin));
  }
  /** Télécharge l'outil une fois, depuis Dreamina, et le revérifie au premier usage de chaque lancement. */
  private programme() {
    this.pret ??= (async () => {
      if (this.r.essai) return this.r.essai;
      const fichier = OUTIL_DREAMINA.fichiers[this.r.cible];
      if (!fichier)
        throw new ErreurDreamina('Dreamina ne propose pas son outil pour cet ordinateur. Choisis un autre moteur vidéo.', 'liaison');
      try {
        const chemin = await recuperer(
          `${OUTIL_DREAMINA.source}/${fichier.nom}`,
          fichier,
          join(this.r.dossier, OUTIL_DREAMINA.version),
          this.r.fetch,
          this.fermeture.signal,
          undefined,
          true,
        );
        chmodSync(chemin, 0o755);
        return [chemin];
      } catch (e) {
        this.r.journal?.(ligneOutil((e as Error).message));
        throw new ErreurDreamina(
          'L’outil de Dreamina n’a pas pu être téléchargé. Vérifie ta connexion Internet, puis réessaie.',
          'liaison',
        );
      }
    })();
    this.pret.catch(() => {
      this.pret = undefined;
    });
    return this.pret;
  }

  private async lancer(args: string[], delai = 60000, arret?: AbortSignal): Promise<Reponse> {
    const [exe, ...avant] = await this.programme();
    mkdirSync(this.r.dossier, { recursive: true });
    // Une clé d'entreprise ou un réglage Dreamina de la machine ne doit pas choisir qui paie. NODE_OPTIONS et ELECTRON_* n'ont rien à y faire.
    const env = {
      ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(ELECTRON_|NODE_OPTIONS$|DREAMINA_)/i.test(k))),
      DREAMINA_CANVAS_STATE_DIR: join(this.r.dossier, 'etat'),
      DREAMINA_CANVAS_NO_UPDATE_NOTIFIER: '1',
      ...(this.r.essai && { ELECTRON_RUN_AS_NODE: '1' }),
    };
    const debut = performance.now();
    return new Promise((ok) => {
      execFile(
        exe,
        [...avant, ...args, '--profile', 'clipclap', '--non-interactive', '--format', 'json'],
        { cwd: this.r.dossier, env, timeout: delai, signal: arret, windowsHide: true, maxBuffer: 16 * 1024 * 1024 },
        (err, stdout, stderr) => {
          const code = err ? (err as { code?: unknown }).code : 0;
          const sortie = typeof code === 'number' ? code : 'coupe';
          // Une erreur sort sur stderr, parfois après une ligne d'information.
          const recu = [stdout, ...stderr.trim().split('\n').reverse()].map(lireJson).find((o) => 'ok' in o) ?? {};
          const reponse: Reponse = {
            sortie,
            donnees: objet(recu.data),
            erreur: recu.error ? objet(recu.error) : undefined,
            partiel: objet(recu.partialData),
          };
          const cause = arret?.aborted ? 'arrêt demandé' : err?.killed ? 'délai dépassé' : typeof code === 'string' ? code : undefined;
          this.r.journal?.(ligneCommande(args, { sortie, cause, ms: performance.now() - debut, recu }, MODELE));
          ok(reponse);
        },
      );
    });
  }
  private async reussir(args: string[], delai?: number, arret?: AbortSignal) {
    const r = await this.lancer(args, delai, arret);
    if (r.sortie !== 0 || r.erreur) throw arret?.aborted ? new Error('Arrêté') : refus(r);
    return r.donnees;
  }

  async connecter(): Promise<CompteDreamina | Echec> {
    this.connexion?.abort();
    const arret = new AbortController();
    this.connexion = arret;
    try {
      const { status, challenge } = await this.reussir(['auth', 'login', '--no-browser'], 60000, arret.signal);
      if (status === 'authorization_required') {
        const { deviceCode, verificationUriComplete: adresse } = objet(challenge);
        if (
          typeof deviceCode !== 'string' ||
          typeof adresse !== 'string' ||
          !URL.canParse(adresse) ||
          new URL(adresse).protocol !== 'https:'
        )
          throw new ErreurDreamina('Dreamina n’a pas donné sa page de connexion. Mets ClipClap à jour, puis réessaie.', 'liaison');
        await this.r.ouvrir(adresse);
        const attente = await this.lancer(['auth', 'wait', '--device-code', deviceCode, '--timeout', '5m'], 330000, arret.signal);
        if (arret.signal.aborted) return arrete;
        // Le délai passé ou une page refermée n'est pas une panne : il suffit de recommencer.
        if (attente.sortie === 20 || attente.erreur?.code === 40011 || attente.erreur?.code === 40014)
          throw new ErreurDreamina('Connexion non confirmée sur la page de Dreamina. Clique de nouveau sur « Connecter ».', 'connexion');
        if (attente.sortie !== 0) throw refus(attente);
      }
      return await this.compte();
    } catch (e) {
      return arret.signal.aborted ? arrete : enEchec(e);
    } finally {
      if (this.connexion === arret) this.connexion = undefined;
    }
  }
  private annuler() {
    this.connexion?.abort();
  }
  async oublier() {
    this.annuler();
    this.modele = undefined;
    if (this.installe) await this.reussir(['auth', 'logout']);
  }
  async compte(): Promise<CompteDreamina | Echec> {
    try {
      const { credits } = await this.lireCompte();
      // Le compte ou son offre a pu changer depuis le dernier catalogue : relire, sinon un compte sans Seedance passerait pour prêt.
      this.modele = undefined;
      await this.capacites();
      return credits === undefined ? {} : { credits };
    } catch (e) {
      return enEchec(e);
    }
  }
  private async lireCompte() {
    // Regarder l'état du compte ne doit pas installer un outil que le créateur n'a pas demandé.
    if (!this.installe) throw new ErreurDreamina('Relie ton compte Dreamina dans Comptes.', 'connexion');
    const { userId, availableCredits, credits } = await this.reussir(['auth', 'account']);
    if (userId == null) throw new ErreurDreamina('Dreamina n’a pas reconnu ton compte. Reconnecte-le dans Comptes.', 'connexion');
    const solde = Number(objet(credits).available ?? availableCredits ?? Number.NaN);
    return { id: String(userId), credits: Number.isFinite(solde) ? solde : undefined };
  }

  /** Mode du modèle qui prend des images de référence, lu dans le catalogue du compte. Un modèle absent se dit avant tout devis. */
  private async capacites() {
    this.modele ??= this.reussir(['model', 'ls', '--type', 'video']).then(({ items }) =>
      liste(liste(items).find((m) => m.model === MODELE)?.modes).find((m) => m.name === 'm2v'),
    );
    const mode = await this.modele.catch((e) => {
      this.modele = undefined;
      throw e;
    });
    if (mode) return mode;
    this.modele = undefined;
    throw new ErreurDreamina('Seedance 2.5 n’est pas ouvert à ton compte Dreamina. Vérifie ton abonnement sur Dreamina.', 'abonnement');
  }
  /** Valeurs envoyées à Dreamina. Le catalogue peut écrire « 720P », et une capacité absente reste inconnue, jamais refusée. */
  private async reglages(duree: unknown, definition: unknown) {
    if (!Number.isInteger(duree) || (duree as number) < 4 || (duree as number) > 30)
      throw new Error(`Choisis une durée de 4 à 30 secondes pour ${NOM}.`);
    if (definition !== '480p' && definition !== '720p') throw new Error(`Choisis la définition de ${NOM} dans Réglages → Vidéos.`);
    const options = liste((await this.capacites()).flags);
    const option = (nom: string) => objet(options.find((f) => String(f.flag).replace(/^-+/, '') === nom));
    const resolutions = option('resolution').values;
    const resolution = Array.isArray(resolutions) ? resolutions.find((v) => etatDe(v) === definition) : definition;
    if (!resolution) throw new ErreurDreamina(`Dreamina ne propose pas ${NOM} en ${definition} avec ton compte.`, 'abonnement');
    const { min, max, values } = option('duration');
    if (
      Number(min) > (duree as number) ||
      Number(max) < (duree as number) ||
      (Array.isArray(values) && !values.map(Number).includes(duree as number))
    )
      throw new Error(`Dreamina ne propose pas ${NOM} en ${duree} secondes. Change la durée de la scène.`);
    return [
      '--mode',
      'm2v',
      '--model',
      MODELE,
      '--ratio',
      '9:16',
      '--resolution',
      String(resolution),
      '--duration',
      String(duree),
      '--count',
      '1',
    ];
  }

  /* ---------- devis ---------- */
  private async deposer(projet: string, fichier: string, arret?: AbortSignal) {
    const { resourceId } = await this.reussir(
      ['resource', 'upload', '--project-id', projet, '--file', fichier, '--type', 'image', '--resource-id', randomUUID()],
      180000,
      arret,
    );
    if (typeof resourceId !== 'string' || !/^[\w-]{1,80}$/.test(resourceId)) throw illisible();
    return resourceId;
  }
  private async brouillon(projet: string, reglages: string[], titre: string, consigne: string, images: string[], arret?: AbortSignal) {
    const { node } = await this.reussir(
      [
        ...['node', 'create', 'video', '--project-id', projet, ...reglages, '--title', titre, '--prompt', consigne],
        ...images.flatMap((id) => ['--ref', `res:${id}`]),
      ],
      60000,
      arret,
    );
    const { nodeId } = objet(node);
    if (typeof nodeId !== 'string' || !/^node_\w+$/.test(nodeId)) throw illisible();
    return nodeId;
  }
  private async devis(projet: string, noeud: string, arret?: AbortSignal) {
    const { items, totalMaxCredits, confirmable } = await this.reussir(
      ['node', 'quote', '--project-id', projet, '--node-id', noeud],
      60000,
      arret,
    );
    const [ligne] = liste(items);
    if (ligne?.error) throw refus({ sortie: 1, donnees: {}, partiel: {}, erreur: objet(ligne.error) });
    // Une ligne sans prix peut accompagner un total de zéro : elle ne vaut pas gratuit.
    if (!ligne || !montantValide('seedance', ligne.maxCredits) || ligne.maxCredits !== totalMaxCredits || confirmable === false)
      throw new Error('Dreamina a répondu, mais son devis est illisible. Aucune vidéo n’est lancée. Réessaie, puis mets ClipClap à jour.');
    return ligne.maxCredits;
  }
  /** Canevas « ClipClap » du compte, créé au premier devis. Les vidéos y restent visibles sur Dreamina. */
  private async espace(compte: string): Promise<Espace> {
    const garde = this.stockage.lire(ESPACE)[ESPACE] as Espace | undefined;
    if (garde?.compte === compte) return garde;
    const projet = randomUUID();
    // Le dossier d'abord : un disque plein ne doit pas laisser un canevas vide chez Dreamina à chaque essai.
    const dossier = this.temporaire();
    try {
      await this.reussir(['canvas', 'create', 'ClipClap', '--project-id', projet]);
      const fichier = join(dossier, 'devis.png');
      writeFileSync(fichier, imageNeutre());
      const espace = { compte, projet, image: await this.deposer(projet, fichier), devis: {} };
      await this.stockage.ecrire({ [ESPACE]: espace });
      return espace;
    } finally {
      this.nettoyer(dossier);
    }
  }
  private async chiffrer(duree: unknown, definition: unknown) {
    const { id } = await this.lireCompte();
    const reglages = await this.reglages(duree, definition);
    const cle = `${definition}:${duree}`;
    const garde = this.stockage.lire(ESPACE)[ESPACE] as Espace | undefined;
    const demander = async () => {
      const espace = await this.espace(id);
      espace.devis[cle] ??= await this.brouillon(espace.projet, reglages, `Devis ${duree} s · ${definition}`, 'Devis', [espace.image]);
      const credits = await this.devis(espace.projet, espace.devis[cle]);
      await this.stockage.ecrire({ [ESPACE]: espace });
      return credits;
    };
    try {
      return await demander();
    } catch (e) {
      // Le créateur a pu supprimer le canevas sur Dreamina. Un devis ne coûte rien : on repart une fois d'un canevas neuf.
      if (garde?.compte !== id || !(e instanceof ErreurDreamina) || !e.inexplique) throw e;
      await this.stockage.retirer(ESPACE);
      return demander();
    }
  }
  prix(duree: unknown, definition: unknown): Promise<PrixSeedance> {
    // L'un après l'autre : deux devis simultanés créeraient deux canevas.
    const suite = this.preparation.then(() => this.chiffrer(duree, definition));
    this.preparation = suite.catch(() => {});
    return suite.then((credits) => ({ credits }), enEchec);
  }

  /* ---------- vidéo ---------- */
  /**
   * Prépare tout ce qui est gratuit (images, brouillon, devis, plafond), puis confie l'envoi payant à `inscrire`,
   * qui ne l'exécute qu'une fois la tentative enregistrée par le moteur.
   */
  async creer(d: DemandeSeedance, inscrire: (envoyer: () => Promise<boolean>) => Promise<void>): Promise<EnvoiSeedance> {
    const arret = new AbortController();
    let dossier = '';
    let args: string[];
    let trace: Trace;
    // Rien n'est encore payé : toute erreur d'ici au bloc suivant doit revenir comme un refus. Une exception passerait pour un envoi sans réponse.
    try {
      dossier = this.temporaire();
      // L'identifiant sert aussi à Dreamina, qui n'accepte qu'un UUID.
      if (!d || typeof d.id !== 'string' || !UUID.test(d.id) || d.modele !== 'seedance') throw new Error('Demande Dreamina invalide.');
      verifierScene(d, NOM);
      if (!montantValide('seedance', d.prix)) throw new Error('Confirme le prix avant de lancer la vidéo.');
      this.attentes.set(d.id, arret);
      const compte = await this.lireCompte();
      const reglages = await this.reglages(d.duree, d.definition);
      const { projet } = await this.espace(compte.id);
      const images: string[] = [];
      for (const [i, image] of d.images.entries()) {
        const [, type, donnees] = image.match(IMAGE) as RegExpMatchArray;
        const fichier = join(dossier, `image-${i + 1}.${type.slice(6).replace('jpeg', 'jpg')}`);
        writeFileSync(fichier, Buffer.from(donnees, 'base64'));
        images.push(await this.deposer(projet, fichier, arret.signal));
      }
      const noeud = await this.brouillon(
        projet,
        reglages,
        `Scène de ${d.duree} s`,
        consigneDreamina(d.prompt, images),
        images,
        arret.signal,
      );
      const credits = await this.devis(projet, noeud, arret.signal);
      // Le prix affiché vient d'un devis antérieur. Le créateur n'a accepté que ce montant.
      if (credits > d.prix)
        throw new Error(`Dreamina demande maintenant ${credits} crédits au lieu de ${d.prix}. Relance pour confirmer ce prix.`);
      if (compte.credits !== undefined && compte.credits < credits)
        throw new ErreurDreamina(`Il te reste ${compte.credits} crédits Dreamina et cette vidéo en demande ${credits}.`, 'quota');
      // Plafonner au devis, pas au prix accepté : le coût du film affiche ce devis « au plus ».
      const accord = await this.reussir(
        ['node', 'confirm', '--project-id', projet, '--node-id', noeud, '--credit-ceiling', String(credits)],
        60000,
        arret.signal,
      );
      if (typeof accord.creditConfirmationToken !== 'string')
        throw new Error('Dreamina n’a pas enregistré ton plafond. Aucune vidéo n’est lancée.');
      trace = { projet, compte: compte.id, le: Date.now(), credits };
      args = [
        'node',
        'run',
        '--project-id',
        projet,
        '--node-id',
        noeud,
        '--submit-id',
        d.id,
        '--credit-token',
        accord.creditConfirmationToken,
      ];
    } catch (e) {
      this.attentes.delete(d?.id);
      return { etat: 'refusee', ...(arret.signal.aborted ? arrete : enEchec(e)) };
    } finally {
      this.nettoyer(dossier);
    }
    let envoi: Promise<EnvoiSeedance> | undefined;
    try {
      if (arret.signal.aborted) return { etat: 'refusee', ...arrete };
      await inscrire(async () => {
        // Dernier moment gratuit : un arrêt demandé pendant la préparation empêche le paiement.
        if (arret.signal.aborted) {
          envoi = Promise.resolve({ etat: 'refusee', ...arrete });
          return false;
        }
        this.attentes.delete(d.id);
        envoi = this.envoyer(d.id, args, trace);
        return (await envoi).etat === 'acceptee';
      });
    } catch (e) {
      if (!envoi) return { etat: 'refusee', ...enEchec(e) };
    } finally {
      if (this.attentes.get(d.id) === arret) this.attentes.delete(d.id);
    }
    return envoi ?? { etat: 'refusee', message: 'Demande non envoyée. Rouvre le film, puis réessaie.', code: 'panne' };
  }

  private async envoyer(id: string, args: string[], trace: Trace): Promise<EnvoiSeedance> {
    // La trace précède le paiement : même sans réponse, la vidéo se retrouve par son identifiant.
    try {
      await this.noter((connues) => ({
        ...Object.fromEntries(Object.entries(connues).filter(([, x]) => !x.close || x.le > trace.le - CONSERVATION)),
        [id]: trace,
      }));
    } catch {
      return { etat: 'refusee', message: DISQUE, code: 'panne' };
    }
    const r = await this.lancer(args, 120000);
    const ligne = liste(r.donnees.items)[0] ?? liste(r.partiel.items)[0] ?? {};
    const acceptee: EnvoiSeedance = { etat: 'acceptee', credits: trace.credits };
    if (['accepted', 'in_progress', 'completed'].includes(etatDe(ligne.state))) return acceptee;
    // Ces codes disent que rien n'est parti : saisie, accord, connexion ou droits. Le code 1 ne le dit pas.
    const avantEnvoi = objet(r.erreur?.localStorage).submissionPhase === 'before_submit';
    if (etatDe(ligne.state) === 'rejected' || avantEnvoi || [2, 10, 11, 13].includes(r.sortie as number)) {
      await this.noter(({ [id]: _, ...autres }) => autres).catch(() => {});
      return { etat: 'refusee', ...enEchec(refus({ ...r, erreur: ligne.error ? objet(ligne.error) : r.erreur })) };
    }
    // Réponse perdue. Relire suffit ; renvoyer pourrait devenir un premier envoi, donc un vrai paiement.
    for (const pause of [2000, 6000]) {
      await attendre(pause * this.rythme);
      const { donnees } = await this.lancer(['operation', 'status', id, '--project-id', trace.projet], 30000);
      if (['pending', 'running', 'succeeded', 'failed'].includes(etatDe(donnees.state))) return acceptee;
    }
    return {
      etat: 'incertaine',
      message: 'Dreamina n’a pas confirmé la vidéo. Cherche son résultat avant de relancer.',
      code: 'panne',
    };
  }

  /** Vrai pour une tentative partie chez Dreamina, qu'Higgsfield ne doit pas compter dans son relevé. */
  connait(id: string) {
    return Object.hasOwn(this.demandes(), id);
  }
  /** Attend la vidéo d'une demande déjà partie. N'envoie jamais de nouvelle génération. */
  async suivre(id: unknown, delai: unknown): Promise<SuiviMagi> {
    const trace = typeof id === 'string' ? this.demandes()[id] : undefined;
    if (!trace || typeof id !== 'string')
      return { etat: 'erreur', message: 'Demande Dreamina inconnue sur cet ordinateur. Cherche la vidéo sur Dreamina.', code: 'panne' };
    this.attentes.get(id)?.abort();
    const arret = new AbortController();
    this.attentes.set(id, arret);
    const fin = Date.now() + Math.min(Math.max(Number(delai) || 0, 0), 3600000);
    const clore = () => this.noter((c) => (c[id] ? { ...c, [id]: { ...c[id], close: true } } : c)).catch(() => {});
    try {
      // Dreamina ne montre une vidéo qu'à son compte. Sans cette phrase, chaque essai échouerait sans dire pourquoi, et le créateur la repaierait.
      const actuel = await this.lireCompte().catch(() => undefined);
      if (actuel && actuel.id !== trace.compte)
        return {
          etat: 'erreur',
          message:
            'Cette vidéo a été payée avec un autre compte Dreamina. Dans Comptes, déconnecte celui-ci et relie l’autre, puis récupère-la.',
          code: 'panne',
        };
      for (;;) {
        const tranche = Math.min(60, Math.max(0, Math.ceil((fin - Date.now()) / 1000)));
        const r = await this.lancer(
          ['operation', 'wait', id, '--project-id', trace.projet, '--timeout', `${tranche}s`],
          (tranche + 30) * 1000,
          arret.signal,
        );
        if (arret.signal.aborted) return { etat: 'erreur', ...arrete };
        const { state, resources, submission } = r.donnees;
        const video = liste(resources).find((x) => etatDe(x.state) === 'succeeded');
        if (etatDe(state) === 'succeeded' && video) {
          const recue = await this.telecharger(trace.projet, video.resourceId, arret.signal);
          await clore();
          return { etat: 'prete', video: recue };
        }
        // Dreamina ne dit pas s'il a rendu les crédits d'une vidéo ratée.
        if (etatDe(state) === 'failed') {
          await clore();
          return {
            etat: 'echec',
            payee: 'inconnu',
            message: 'Dreamina n’a pas réussi cette vidéo. Vérifie tes crédits sur Dreamina, puis adoucis la consigne ou réessaie.',
            code: 'panne',
          };
        }
        if (etatDe(state) === 'awaiting_confirmation' && objet(submission).resubmittable === true)
          return { etat: 'echec', message: 'Cette vidéo n’est jamais partie chez Dreamina. Tu peux la relancer.', code: 'panne' };
        const refusee = [2, 11, 13].includes(r.sortie as number) ? refus(r) : undefined;
        if (refusee) return { etat: 'erreur', ...enEchec(refusee) };
        if (Date.now() >= fin)
          return {
            etat: 'attente',
            ...(r.sortie === 0 || r.sortie === 20
              ? { message: 'Dreamina prépare encore la vidéo. Réessaie dans quelques minutes.', code: 'panne' as const }
              : enEchec(refus(r))),
          };
        // Une coupure passagère ne doit pas arrêter l'attente : la vidéo continue chez Dreamina.
        await attendre(3000 * this.rythme, undefined, { signal: arret.signal }).catch(() => {});
      }
    } catch (e) {
      return { etat: 'erreur', ...(arret.signal.aborted ? arrete : enEchec(e)) };
    } finally {
      if (this.attentes.get(id) === arret) this.attentes.delete(id);
    }
  }
  lacher(id: unknown) {
    if (typeof id === 'string') this.attentes.get(id)?.abort();
  }
  /** À la sortie de l'app. L'envoi payant n'est jamais coupé : il finit seul, et sa trace est déjà écrite. */
  fermer() {
    this.annuler();
    this.fermeture.abort();
    for (const arret of this.attentes.values()) arret.abort();
  }

  private async telecharger(projet: string, ressource: unknown, arret: AbortSignal) {
    const dossier = this.temporaire();
    try {
      const fichier = join(dossier, 'video.mp4');
      const r = await this.lancer(['resource', 'download', String(ressource), '--project-id', projet, '--output', fichier], 300000, arret);
      if (r.sortie !== 0 || !existsSync(fichier) || statSync(fichier).size > VIDEO_MAX)
        throw new Error('Téléchargement de la vidéo interrompu. Récupère-la de nouveau, sans nouvelle génération.');
      return new Uint8Array(readFileSync(fichier));
    } finally {
      this.nettoyer(dossier);
    }
  }
  private temporaire() {
    mkdirSync(this.r.dossier, { recursive: true });
    return mkdtempSync(join(this.r.dossier, TRAVAIL));
  }
  /** Un antivirus peut tenir un fichier sous Windows : le prochain lancement finit le ménage, la vidéo reçue ne se perd pas pour ça. */
  private nettoyer(dossier: string) {
    try {
      if (dossier) rmSync(dossier, { recursive: true, force: true });
    } catch (e) {
      console.warn('Dreamina, dossier temporaire gardé', (e as NodeJS.ErrnoException).code);
    }
  }
  private demandes() {
    return (this.stockage.lire(DEMANDES)[DEMANDES] ?? {}) as Record<string, Trace>;
  }
  private noter(modifier: (connues: Record<string, Trace>) => Record<string, Trace>) {
    const ecriture = this.carnet.then(() => this.stockage.ecrire({ [DEMANDES]: modifier(this.demandes()) }));
    this.carnet = ecriture.catch(() => {});
    return ecriture;
  }
}
