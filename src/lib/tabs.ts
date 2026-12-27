import type { MoteurHiggsfield } from './platform/contrat.ts';
import { takeSource } from './takes.ts';

export type Site = 'gpt' | 'grok' | 'claude' | MoteurHiggsfield;
const noms: Record<Site, string> = { gpt: 'ChatGPT', claude: 'Claude', grok: 'Grok', wan: 'Happy Wan', magi: 'Magi 2' };
/** Modèle payant : une clé au lieu d'un compte, un prix à confirmer et un prompt par scène. */
export const estHiggsfield = (s: unknown): s is MoteurHiggsfield => s === 'wan' || s === 'magi';
/** Service de génération de chaque vidéo, par clé de fichier ou de prise. Une vidéo ajoutée à la main n'y figure pas. */
export type MoteursVideo = Record<string, 'grok' | MoteurHiggsfield>;
export const moteurValide = (cle: string, s: unknown): s is MoteursVideo[string] =>
  /^video:\d+$/.test(takeSource(cle) ?? cle) && (s === 'grok' || estHiggsfield(s));
export const siteName = (s: Site) => noms[s];

// Les erreurs déjà enregistrées gardent le nom de l’outil local. Ne pas modifier le texte utilisé pour déterminer le remède.
export const serviceMessage = (text: string) =>
  text
    .replace(/\bChatGPT \(Codex\)|\bCodex\b/g, 'ChatGPT')
    .replace(/\bClaude Code\b/g, 'Claude')
    .replace(/\bGrok Build\b/g, 'Grok');
