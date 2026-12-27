import type { DefinitionWan, MoteurHiggsfield } from './contrat.ts';

export type ActionProduction = { etape: 1 | 2 | 3 } | { tache: string; recuperer: boolean };
/** Modèle payant, définition et prix en dollars acceptés par tâche vidéo. Ils valent pour tout l'ordre, même si le réglage change ensuite. */
export type PrixConfirmes = { moteur: MoteurHiggsfield; definition: DefinitionWan; usd: Record<string, number>; parDeux?: boolean };
export type OrdreProduction = { projet: string; revision: string; action: ActionProduction; prix?: PrixConfirmes };
export type Suivi = { id: string; title: string; stage: string; since: number; references?: number; habituel?: number; limite?: number };
export type Avancement = { recu?: string; gpt?: Suivi; grok?: Suivi; autreVideo?: Suivi };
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
      debut(): Promise<OrdreProduction>;
      progres(p: Avancement): Promise<void>;
      fin(message: string, erreur: boolean): Promise<void>;
      interruption(f: (immediat: boolean) => void): void;
    };
  }
}
