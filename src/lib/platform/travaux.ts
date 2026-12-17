export type ActionProduction = { etape: 1 | 2 | 3 } | { tache: string; recuperer: boolean };
export type OrdreProduction = { projet: string; revision: string; action: ActionProduction };
export type Suivi = { id: string; title: string; stage: string; since: number; references?: number };
export type Avancement = { recu?: string; gpt?: Suivi; grok?: Suivi };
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
