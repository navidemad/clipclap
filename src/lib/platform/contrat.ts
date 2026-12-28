// Contrat de la page et du preload. Aucune dépendance à Node, Electron ou Svelte.

import type { Montage } from './montage.ts';
import type { Projets } from './projets.ts';
import type { Telephone } from './telephone.ts';
import type { CompteTikTok } from './tiktok.ts';
import type { Transcription } from './transcription.ts';
import type { Travaux } from './travaux.ts';

declare global {
  interface Window {
    readonly studio: Pont;
  }
}

/** État des outils IA (Claude Code, Codex, Grok Build), téléchargés une fois par l'app. */
export type EtatOutils =
  { etat: 'absents' } | { etat: 'installation'; progression: number } | { etat: 'prets' } | { etat: 'erreur'; message: string };
/**
 * Mise à jour de l'app. `inactive` hors de l'app installée. `prete` : la nouvelle version est téléchargée et vérifiée,
 * elle s'installe à la fermeture ou au redémarrage. `bloquee` : elle ne peut pas remplacer l'app (lancée depuis l'image disque…).
 */
export type EtatMiseAJour = { actuelle: string } & (
  | { etat: 'inactive' | 'attente' | 'recherche' }
  | { etat: 'a-jour' | 'erreur'; verifiee: number }
  | { etat: 'prete'; version: string }
  | { etat: 'redemarrage'; version: string; raison: string | null }
  | { etat: 'bloquee'; version: string; message: string }
);
export type Agent = 'grok' | 'claude' | 'claude-brouillon' | 'codex' | 'codex-text' | 'codex-write' | 'tiktok';
export type Catalog = { plan: string; models: { value: string; name: string }[]; model: string; efforts: string[] };
type Writing = { model?: string; effort?: string; target?: string };
export type Action =
  | { check: true; writing?: Writing }
  | { writing?: Writing; text: string; images: string[]; id?: string; duration?: number }
  | { collect: string }
  | { url: string; essai: number; texte?: boolean };
export type Demande = { agent: Agent } & Action;
export type Evenement = { message: unknown } | { fin: true; erreur?: string };
export type AgentCompte = 'claude' | 'codex' | 'grok';

/**
 * Cause d'un échec, donnée par le service qui l'a constaté. Elle choisit le geste proposé ; la phrase sert seulement à être lue.
 * `connexion` : compte à relier. `cle` et `cle_absente` : clé Higgsfield. `quota` : limite de l'abonnement atteinte.
 * `frais` : dépassement payant possible. `confidentialite` : réglage de Grok. `delai` : rien reçu à temps.
 * `abonnement` : compte relié, mais son offre n'ouvre pas ce modèle. `liaison` : l'outil local ne répond pas.
 * `panne` : tout le reste, à réessayer.
 */
export type CodeErreur =
  'connexion' | 'abonnement' | 'cle' | 'cle_absente' | 'quota' | 'frais' | 'confidentialite' | 'delai' | 'liaison' | 'panne';
export type Echec = { message: string; code: CodeErreur };
/** Electron ne transmet que le texte d'une erreur : un échec revient donc comme une réponse, avec son code. */
export type PrixMagi = { usd: number } | Echec;

/** Clé Higgsfield de ce poste. La page peut l'enregistrer ou l'effacer, jamais la relire. */
export type EtatHiggsfield = { cle: boolean };
/** Modèles vidéo payants d'Higgsfield. Ils partagent la clé, les prompts et la récupération. */
export type MoteurHiggsfield = 'wan' | 'magi';
/** Définition d'Happy Wan. Le 1080p, deux fois plus cher, n'est pas proposé : le montage agrandit le 720p. Magi 2 n'a que la sienne. */
export type DefinitionWan = '480p' | '720p';
export type DemandeMagi = {
  modele: MoteurHiggsfield;
  definition: DefinitionWan;
  /** Identifiant de la tentative, enregistré sur la scène avant l'envoi. Il empêche aussi un double paiement. */
  id: string;
  prompt: string;
  duree: number;
  /** Images en data URL, dans l'ordre des repères @Image1, @Image2… */
  images: string[];
  /** Prix en dollars accepté par l'utilisateur. Le Studio refuse l'envoi si Higgsfield demande plus. */
  prix: number;
};
export type EnvoiMagi =
  | { etat: 'acceptee'; usd: number }
  /** Rien n'est parti, ou Higgsfield a refusé : aucune vidéo ne sera facturée. */
  | ({ etat: 'refusee' } & Echec)
  /** La réponse s'est perdue : la vidéo existe peut-être. */
  | ({ etat: 'incertaine' } & Echec);
/** Vidéo Higgsfield du bilan dont le coût réel manque. `usd` est le prix accepté. `id` manque sur les anciens films. */
export type LigneCout = { id?: string; sortie: string; moteur: MoteurHiggsfield; usd: number };
// Premières observations depuis le début de ce suivi, en ms. Un état peut passer entre deux lectures.
// Le téléchargement a sa propre durée. Une récupération ouvre une autre fenêtre d’observation.
export type SuiviWan = {
  lectures: number;
  fileObserveeMs?: number;
  traitementObserveMs?: number;
  finObserveeMs?: number;
  telechargementMs?: number;
};
export type SuiviMagi = (
  | { etat: 'prete'; video: Uint8Array }
  /** `echec` est définitif et non facturé, sauf `payee` : le service ne dit pas s'il a rendu le prix. `attente` et `erreur` laissent la demande récupérable. */
  | ({ etat: 'attente' | 'echec' | 'erreur'; payee?: 'inconnu' } & Echec)
) & { suiviWan?: SuiviWan };

/** Seedance, par l'outil officiel de Dreamina : un compte au lieu d'une clé, et des crédits au lieu de dollars. */
export type MoteurDreamina = 'seedance';
/** Moteurs dont chaque vidéo a un prix à confirmer et sa propre consigne. */
export type MoteurPayant = MoteurHiggsfield | MoteurDreamina;
/** Même demande que pour Higgsfield. `prix` est le plafond accepté, en crédits : Dreamina refuse lui-même de le dépasser. */
export type DemandeSeedance = Omit<DemandeMagi, 'modele'> & { modele: MoteurDreamina };
export type PrixSeedance = { credits: number } | Echec;
export type EnvoiSeedance = { etat: 'acceptee'; credits: number } | Exclude<EnvoiMagi, { etat: 'acceptee' }>;
/** Compte Dreamina relié. `credits` manque quand le service ne le donne pas. */
export type CompteDreamina = { credits?: number };

export type Dossier = { id: string; name: string };
export type Recu = { id: number; nom: string; taille: number };
export interface Pont {
  radar: {
    lire(fichier?: string): Promise<import('../radar.ts').Radar | null>;
    oublier(): Promise<void>;
    /** Points [relevé, vues] gardés sur cet ordinateur, par vidéo. 300 vidéos au plus. */
    historique(ids: string[]): Promise<import('../radar.ts').Series>;
    /** Dernière mesure connue de chaque vidéo vue depuis 30 jours, y compris celles sorties du relevé. */
    archive(): Promise<import('../radar.ts').Archive>;
    suivies(): Promise<string[]>;
    suivre(video: string, oui: boolean): Promise<void>;
    /** Analyses ChatGPT gardées 30 jours sur cet ordinateur, par vidéo. 300 vidéos au plus. */
    analyses(ids: string[]): Promise<Record<string, import('../radar.ts').AnalyseGardee>>;
    /** Remplace l'analyse de la vidéo ; le moteur la revérifie. */
    garderAnalyse(video: string, analyse: import('../radar.ts').Analyse): Promise<import('../radar.ts').AnalyseGardee>;
    /** Lectures des légendes par ChatGPT, gardées 30 jours sur cet ordinateur. 300 vidéos au plus. */
    lectures(ids: string[]): Promise<Record<string, import('../radarLecture.ts').LectureGardee>>;
    /** Remplace les lectures de ces vidéos ; le moteur revérifie chacune. 300 vidéos au plus. */
    garderLectures(
      lectures: Record<string, import('../radarLecture.ts').Lecture>,
    ): Promise<Record<string, import('../radarLecture.ts').LectureGardee>>;
    /** Textes lus sur TikTok à la demande, gardés 30 jours sur cet ordinateur. 300 vidéos au plus. */
    textes(ids: string[]): Promise<Record<string, import('../radarLecture.ts').Texte>>;
    /** Garde le texte de ces vidéos ; le moteur le borne. 300 vidéos au plus. */
    garderTextes(textes: Record<string, import('../radarLecture.ts').Texte>): Promise<void>;
    /** Heure où le Studio a reçu chaque vidéo pour la première fois. 300 vidéos au plus. */
    apparitions(ids: string[]): Promise<Record<string, number>>;
    /** Note la visite du Radar et rend la précédente, null à la toute première. */
    visiter(): Promise<number | null>;
  };
  projets: Projets;
  transcription?: Transcription;
  travaux?: Travaux;
  bureau?: {
    archive(): Promise<{ id: string; nom: string } | undefined>;
    destination(): Promise<string | undefined>;
    ecouter(f: () => void): () => void;
  };
  montage: Montage;
  /** Envoi du dernier MP4 vers le téléphone, par le réseau local. */
  telephone?: Telephone;
  pont: 3;
  version(): Promise<{ coquille: string; pont: 3; plateforme: string }>;
  liaison: {
    demander(message: Demande, rappel: (e: Evenement) => void): () => void;
  };
  outils: { etat(): Promise<EtatOutils>; ecouter(f: (etat: EtatOutils) => void): () => void };
  miseAJour?: {
    etat(): Promise<EtatMiseAJour>;
    /** Cherche tout de suite une nouvelle version et la télécharge ; rend l'état obtenu. */
    verifier(): Promise<EtatMiseAJour>;
    /** Redémarre pour installer la version prête, une fois les générations en cours finies. */
    installer(): Promise<void>;
    ecouter(f: (etat: EtatMiseAJour) => void): () => void;
  };
  comptes: { connecter(agent: AgentCompte): Promise<void> };
  higgsfield?: {
    etat(): Promise<EtatHiggsfield>;
    /** Vérifie la clé auprès d'Higgsfield sans rien générer, puis la chiffre sur ce poste. */
    enregistrer(cle: string): Promise<void>;
    oublier(): Promise<void>;
    /** Prix en dollars d'une vidéo de cette durée avec ce modèle, sans rien générer. */
    estimer(secondes: number, modele: MoteurHiggsfield, definition: DefinitionWan): Promise<PrixMagi>;
    /** Coût réel de vidéos reçues, promotion déduite, dans l'ordre des lignes. `null` tant qu'il est inconnu. */
    couts?(projet: string, lignes: LigneCout[]): Promise<(number | null)[]>;
    /** Réservé au contexte de production : la fenêtre ne peut pas lancer une vidéo payante. */
    creer?(demande: DemandeMagi): Promise<EnvoiMagi>;
    suivre?(id: string, delai: number): Promise<SuiviMagi>;
    lacher?(id: string): Promise<void>;
  };
  dreamina?: {
    /** Installe l'outil officiel s'il manque, ouvre la page de connexion, puis attend l'accord du créateur (5 minutes au plus). */
    connecter(): Promise<CompteDreamina | Echec>;
    oublier(): Promise<void>;
    /** Lit le compte sans rien installer ni dépenser. */
    compte(): Promise<CompteDreamina | Echec>;
    /** Devis en crédits d'une vidéo de cette durée, sans la générer. */
    estimer(secondes: number, definition: DefinitionWan): Promise<PrixSeedance>;
    /** Dernières commandes envoyées à Dreamina, une par ligne, pour le rapport de Debug. Ni consigne, ni jeton, ni identité. */
    journal(): Promise<string[]>;
    /** Réservé au contexte de production, comme pour Higgsfield. */
    creer?(demande: DemandeSeedance): Promise<EnvoiSeedance>;
    suivre?(id: string, delai: number): Promise<SuiviMagi>;
    lacher?(id: string): Promise<void>;
  };
  /** Statistiques du compte TikTok du créateur, en lecture seule. */
  compteTikTok?: CompteTikTok;
  fermeture: { preparer(f: () => Promise<void>): void };
  stockage: {
    lire(cles?: string | string[] | null): Promise<Record<string, unknown>>;
    ecrire(objet: Record<string, unknown>): Promise<void>;
    retirer(cles: string | string[]): Promise<void>;
  };
  dossier: {
    actuel(): Promise<Dossier | null>;
    choisir(): Promise<Dossier | null>;
    oublier(): Promise<void>;
    verifier(id: string): Promise<boolean>;
    /** Ouvre le dossier où ClipClap range les films. */
    ouvrir(): Promise<void>;
    /** Ouvre le dossier de ce film. Faux tant que rien n'y est écrit. */
    montrer(projet: string): Promise<boolean>;
  };
  telechargements: {
    ouvrir(demande: { chemin: string; dossier?: string; conflit?: 'overwrite' | 'uniquify'; taille: number }): Promise<string>;
    bloc(id: string, donnees: Uint8Array): Promise<void>;
    terminer(id: string, empreinte?: Uint8Array): Promise<Recu>;
    annuler(id: string): Promise<void>;
  };
  notifier(message: string): Promise<void>;
}
