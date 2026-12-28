import type { DefinitionWan, MoteurHiggsfield } from './contrat.ts';

/** Étapes : 1 planches, 2 images des scènes, 3 vidéos, 4 miniature (demandée entre les images et les vidéos). */
export type ActionProduction = { etape: 1 | 2 | 3 | 4; deuxImages?: true; anticiper?: true } | { tache: string; recuperer: boolean };
/** Modèle payant, définition et prix en dollars acceptés par tâche vidéo. Ils valent pour tout l'ordre, même si le réglage change ensuite. */
export type PrixConfirmes = {
  moteur: MoteurHiggsfield;
  definition: DefinitionWan;
  usd: Record<string, number>;
  /** À quatre, la place supplémentaire est réservée au prix le plus bas du devis initial. */
  simultanees?: 1 | 2 | 3 | 4;
  /** Par tâche destinataire, empreinte du raccord fixe approuvé pour ce lot Happy Wan. */
  decors?: Record<string, string>;
};
// L’accord est propre à ce lot Happy Wan. Sans choix explicite, une seule vidéo part à la fois.
export function limiteVideos(prix?: PrixConfirmes) {
  return prix?.moteur === 'wan' && (prix.simultanees === 2 || prix.simultanees === 3 || prix.simultanees === 4) ? prix.simultanees : 1;
}
export function prixMinimum(prix: PrixConfirmes) {
  return Math.min(...Object.values(prix.usd));
}
export type Reprise = { projet: string; tache: string; id: string; revision: string };
export type OrdreProduction = { projet: string; revision: string; action: ActionProduction; prix?: PrixConfirmes };
export type Suivi = { id: string; title: string; stage: string; since: number; references?: number; habituel?: number; limite?: number };
export type Avancement = { brouillon?: number; recu?: string; gpt?: Suivi; autreImage?: Suivi; grok?: Suivi; autresVideos?: Suivi[] };
export type TravailProduction = {
  projet: string;
  etat: 'attente' | 'actif' | 'pause' | 'arret' | 'termine';
  progres?: Avancement;
  message?: string;
  erreur?: boolean;
};
export interface Travaux {
  revision(projet: string): Promise<string>;
  lancer(ordre: OrdreProduction): Promise<void>;
  liste(): Promise<TravailProduction[]>;
  arreter(projet: string, immediat: boolean): Promise<void>;
  ecouter(f: (e: TravailProduction) => void): () => void;
}
declare global {
  interface Window {
    readonly atelier?: {
      debut(): Promise<OrdreProduction | { projet: string; reprises: Reprise[] }>;
      progres(p: Avancement): Promise<void>;
      fin(message: string, erreur: boolean): Promise<void>;
      interruption(f: (immediat: boolean) => void): void;
    };
  }
}
