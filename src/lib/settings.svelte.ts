import { type OS, os } from './platform';
import type { DefinitionWan } from './platform/contrat';

// L’IA qui écrit l’histoire et les scènes. Codex garde les images et les autres demandes de texte.
export type Writer = 'claude' | 'chatgpt';
export const writers = ['claude', 'chatgpt'] as const;
export const writerName = (writer: Writer) => (writer === 'chatgpt' ? 'ChatGPT' : 'Claude');
export const writerSite = (writer: Writer): 'gpt' | 'claude' => (writer === 'chatgpt' ? 'gpt' : 'claude');
/** Sans choix enregistré : Claude sur Mac, ChatGPT ailleurs. */
export const defaultWriter = (o: OS = os): Writer => (o === 'mac' ? 'claude' : 'chatgpt');
export const steps = [
  ['adaptationWriter', 'Adaptation'],
  ['changeWriter', 'Modifications'],
  ['packageWriter', 'Rédaction du scénario'],
] as const;
export type Step = (typeof steps)[number][0];
export const profiles = {
  eco: 'Économique',
  balanced: 'Équilibré',
  quality: 'Approfondi',
  custom: 'Personnalisé',
};
/**
 * Moteur des prochaines vidéos. Une demande déjà partie garde le sien. Magi 2 n’est plus proposé : il demande une offre Enterprise.
 * Ses anciennes vidéos gardent leur nom, leur coût et leur reprise (`Site`, tabs.ts).
 */
export const moteursVideo = ['grok', 'wan', 'seedance'] as const;
export type MoteurVideo = (typeof moteursVideo)[number];
/** Commune à Happy Wan et à Seedance. Le montage agrandit ces vidéos en 1080p. 480p coûte environ deux fois moins cher et sert aux essais. */
export const definitionsWan = ['720p', '480p'] as const satisfies readonly DefinitionWan[];
/**
 * Dollars par seconde annoncés par Higgsfield le 23 décembre 2026, et crédits par seconde de Seedance 2.5 annoncés par Dreamina le
 * 19 décembre 2026 hors promotion, comme dans SETUP.md. Un ordre de grandeur pour choisir : le vrai prix est demandé avant chaque lancement.
 */
export const tarifsSeconde = { wan: { '720p': 0.1, '480p': 0.05 }, seedance: { '720p': 37, '480p': 17 } };
type Choice = { model: string; effort: string };
/** Happy Wan et Seedance enchaînent plusieurs plans dans une même vidéo : leurs prochains scénarios ont moins de scènes, plus longues. */
export const scenesLongues = () => settings.moteurVideo !== 'grok';
export interface Settings {
  pausedFilms: string[];
  /** Absent tant que rien n’est choisi : une sauvegarde relue sur l’autre système y garde le choix par défaut. */
  writer?: Writer;
  profile: keyof typeof profiles;
  writingChoices: Record<string, Choice>;
  moteurVideo: MoteurVideo;
  definitionWan: DefinitionWan;
  /** Sous-dossier de Téléchargements quand aucun dossier n’est choisi. Il ne se règle plus : un nom déjà personnalisé reste utilisé. */
  folder: string;
}
export const DEF: Settings = {
  pausedFilms: [],
  writer: undefined,
  profile: 'balanced',
  writingChoices: {},
  moteurVideo: 'grok',
  definitionWan: '720p',
  folder: 'Studio',
};

export const settings = $state<Settings>({ ...DEF });
export const storyWriter = (): Writer => settings.writer ?? defaultWriter();
// Chaque IA a ses modèles : passer de l’une à l’autre retrouve les choix de chacune.
const choiceKey = (step: Step, writer: Writer) => `${step}:${writer}`;
export const choice = (step: Step, writer = storyWriter()): Choice =>
  settings.writingChoices[choiceKey(step, writer)] ?? { model: '', effort: '' };
export function setChoice(step: Step, model: string, effort = '') {
  settings.writingChoices = { ...settings.writingChoices, [choiceKey(step, storyWriter())]: { model, effort } };
}

function task(step: Step, writer: Writer) {
  const profile = settings.profile;
  const agent = writer === 'claude' ? 'claude' : profile === 'balanced' ? 'codex-text' : 'codex-write';
  const target = profile === 'quality' ? 'high' : profile === 'eco' || step === 'changeWriter' ? 'low' : 'medium';
  const writing = profile === 'custom' ? { ...choice(step, writer), target } : { target };
  return { writer, agent, writing } as const;
}
/** Histoire et scènes, avec l’IA choisie. Un instantané par tâche : les suites du scénario gardent les mêmes choix. */
export const writingTask = (step: Step) => task(step, storyWriter());
/** Autres demandes de texte (traduction, corrections, Radar, musique, relecture, titres) : toujours ChatGPT. */
export const chatgptTask = (step: Step) => task(step, 'chatgpt');
export type WritingTask = ReturnType<typeof writingTask>;

/** Modèles livrés avec le Studio. */
export const files = $state({ thumbnail: '' });

export async function loadSettings() {
  const thumbnail = await fetch('/prompt-miniature.txt');
  if (!thumbnail.ok) throw new Error('Modèle de miniature introuvable. Redémarre ClipClap.');
  files.thumbnail = (await thumbnail.text()).trim();
  const o = await window.studio.stockage.lire('settings');
  const s = (o.settings || {}) as Partial<Settings> & Record<string, unknown>;
  for (const k of [
    'adaptationWriter',
    'packageWriter',
    'changeWriter',
    'grokTab',
    'botRules',
    'retries',
    'attach',
    'showTabs',
    'grokMode',
    'vidTimeout',
    'attachGpt',
    'attachGrok',
    'parallel',
    'theme',
    'botUrl',
    'grokNew',
    'newChat',
    // Planches, raccord, message de Grok et délais : l’app s’en charge. Un ancien choix n’aurait plus d’écran pour le changer.
    'botRefs',
    'continuity',
    'botTemplate',
    'botTimeout',
    'imgTimeout',
  ])
    delete s[k]; // theme : réglage retiré en 0.7 (sombre seul)
  Object.assign(settings, DEF, s);
  settings.pausedFilms = Array.isArray(s.pausedFilms) ? s.pausedFilms.filter((id: unknown) => typeof id === 'string') : [];
  if (!Object.hasOwn(profiles, settings.profile)) settings.profile = DEF.profile;
  if (!writers.some((w) => w === settings.writer)) settings.writer = undefined;
  // La même clé Higgsfield ouvre Happy Wan : revenir à Grok demanderait un compte que l’utilisateur n’a peut-être pas.
  if ((s.moteurVideo as string) === 'magi') settings.moteurVideo = 'wan';
  if (!moteursVideo.includes(settings.moteurVideo)) settings.moteurVideo = DEF.moteurVideo;
  if (!definitionsWan.includes(settings.definitionWan)) settings.definitionWan = DEF.definitionWan;
  settings.writingChoices = {};
  for (const [step] of steps) {
    for (const writer of writers) {
      const key = choiceKey(step, writer);
      const item = s.writingChoices?.[key];
      if (item && typeof item.model === 'string' && typeof item.effort === 'string') {
        settings.writingChoices[key] = { model: item.model, effort: item.effort };
      }
    }
  }
}

// Les rubriques modifient une seule clé. Écrire les instantanés dans l'ordre,
// même si la page de réglages est quittée puis rouverte entre deux changements.
export const confirmation = $state({ saved: '', failed: '' });
let lastWrite = Promise.resolve();
export async function flushSettings() {
  await lastWrite;
  if (confirmation.failed) throw new Error('Réenregistre tes réglages avant de continuer.');
}
let timer: ReturnType<typeof setTimeout>;
export async function saveSettings(section: string) {
  const out = $state.snapshot(settings);
  clearTimeout(timer);
  confirmation.saved = confirmation.failed = '';
  const writing = lastWrite.then(() => window.studio.stockage.ecrire({ settings: out }));
  const settled = writing.catch(() => {});
  lastWrite = settled;
  try {
    await writing;
    if (lastWrite !== settled) return;
    confirmation.saved = section;
    timer = setTimeout(() => (confirmation.saved = ''), 2500);
  } catch {
    if (lastWrite === settled) confirmation.failed = section;
  }
}
