import type { MoteurHiggsfield, MoteurPayant } from './platform/contrat.ts';
import { takeSource } from './takes.ts';

export type Site = 'gpt' | 'grok' | 'claude' | MoteurPayant;
const noms: Record<Site, string> = {
  gpt: 'ChatGPT',
  claude: 'Claude',
  grok: 'Grok',
  wan: 'Happy Wan',
  magi: 'Magi 2',
  seedance: 'Seedance',
};
/** Vidéo payée à l'unité : un prix à confirmer et une consigne par scène, écrite d'après ses images. */
export const estPayant = (s: unknown): s is MoteurPayant => s === 'seedance' || estHiggsfield(s);
/** Modèle d'Higgsfield : une clé au lieu d'un compte, et un prix en dollars. */
export const estHiggsfield = (s: unknown): s is MoteurHiggsfield => s === 'wan' || s === 'magi';
/** Service de génération de chaque vidéo, par clé de fichier ou de prise. Une vidéo ajoutée à la main n'y figure pas. */
export type MoteursVideo = Record<string, 'grok' | MoteurPayant>;
export const moteurValide = (cle: string, s: unknown): s is MoteursVideo[string] =>
  /^video:\d+$/.test(takeSource(cle) ?? cle) && (s === 'grok' || estPayant(s));
export const siteName = (s: Site) => noms[s];
/** Compte à relier pour ce service. Celui de Seedance porte un autre nom. */
export const nomCompte = (s: Site) => (s === 'seedance' ? 'Dreamina' : noms[s]);
/** Site qui reçoit les images d'une vidéo payée et la facture. */
export const fournisseur = (s: MoteurPayant) => (s === 'seedance' ? 'Dreamina' : 'Higgsfield');

// Les erreurs déjà enregistrées gardent le nom de l’outil local. Ne pas modifier le texte utilisé pour déterminer le remède.
export const serviceMessage = (text: string) =>
  text
    .replace(/\bChatGPT \(Codex\)|\bCodex\b/g, 'ChatGPT')
    .replace(/\bClaude Code\b/g, 'Claude')
    .replace(/\bGrok Build\b/g, 'Grok');
