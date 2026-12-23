import type { Bornes } from '../coupe.ts';

export type DemandeMontage = {
  projet: string;
  repertoire: string;
  dossier?: string;
  scenes: number[];
  /** Images à garder pour chaque scène, celles qui ont servi à caler les sous-titres. Sans bornes, la prise reste entière. */
  coupes?: (Bornes | undefined)[];
  srt: string;
  ass?: string;
};
export type Film = { jeton: string; relatif: string; id: number; taille: number; mode: 'aucun' | 'incrustes' | 'separes' };
export type EtatMontage = { projet: string; etape?: string; progression?: number; erreur?: string; film?: Film };
export interface Montage {
  lancer(demande: DemandeMontage): Promise<void>;
  annuler(projet: string): Promise<void>;
  etat(projet: string): Promise<EtatMontage>;
  /** Gain en dB de chaque scène, constant sur toute la prise : le même dans le film, l'aperçu et les scripts de secours. */
  gains(projet: string, scenes: number[]): Promise<number[]>;
  montrer(projet: string): Promise<void>;
  ecouter(f: (etat: EtatMontage) => void): () => void;
}
