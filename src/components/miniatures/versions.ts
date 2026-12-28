import type { Cover } from '@/lib/thumbnail';

/** Une version de la miniature, dans la rangée, en grand et dans la comparaison. */
export interface Version {
  cle: string;
  nom: string;
  /** Ce qui la distingue, en un ou deux mots : « Retenue », « Affiche de la série ». */
  etat?: string;
  fond?: string;
  /** Titre posé par ClipClap. Absent : l’affiche porte déjà le sien. */
  titre?: Cover;
}
/** Place gardée dans la comparaison pour ce que ChatGPT n’a pas encore dessiné. */
export interface Attendue {
  nom: string;
  texte: string;
  /** La demande est partie. */
  active?: boolean;
}
export const VUES = [
  ['tiktok', 'Dans TikTok'],
  ['comparer', 'Comparer'],
] as const;
export type Vue = (typeof VUES)[number][0];
