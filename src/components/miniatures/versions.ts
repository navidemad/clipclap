import type { Cover } from '@/lib/thumbnail';

/** Une version de la miniature, dans la colonne, en grand et dans la comparaison. */
export interface Version {
  cle: string;
  nom: string;
  /** Ce qui la distingue, en un ou deux mots : « Retenue », « Affiche de la série ». */
  etat?: string;
  fond?: string;
  /** Titre posé par ClipClap. Absent : l’affiche porte déjà le sien. */
  titre?: Cover;
}
export const VUES = [
  ['tiktok', 'Dans TikTok'],
  ['affiche', 'Affiche seule'],
  ['profil', 'Sur ton profil'],
  ['comparer', 'Comparer'],
] as const;
export type Vue = (typeof VUES)[number][0];
