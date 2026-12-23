export const QWEN = 'Qwen3-ASR 1.7B';
export const langues = {
  french: 'français',
  english: 'anglais',
  spanish: 'espagnol',
  portuguese: 'portugais',
  italian: 'italien',
  german: 'allemand',
  arabic: 'arabe',
};
/** Un brouillon venu du Radar peut porter le nom d'une autre langue (« roumain ») : rien ne doit alors la remplacer en silence. */
export const langueConnue = (lang: string) => Object.hasOwn(langues, lang || 'french');
export type Choix = { projet: string; model: string; language: string };
export type Texte = { transcript: string; tsource: string; sourceCues?: { text: string; start: number; end: number }[] };
export type SuiviVoix = Choix & { since: number; stage: string; loadedMB?: number; saving?: boolean; fin?: 'ok' | 'erreur' | 'arret' };
export interface Transcription {
  lancer(d: Choix): Promise<void>;
  annuler(projet: string): Promise<void>;
  etat(): Promise<SuiviVoix | undefined>;
  ecouter(f: (s: SuiviVoix) => void): () => void;
}
declare global {
  interface Window {
    readonly voix?: {
      source(): Promise<Choix & { media: string }>;
      passage(pcm: Float32Array): Promise<string>;
      progression(stage: string, mb?: number): Promise<void>;
      fin(resultat?: Texte, erreur?: string): Promise<void>;
    };
  }
}
