import { type OS, os } from './platform';
import type { DefinitionWan } from './platform/contrat';
import type { Site } from './tabs';

// L’IA qui écrit l’histoire et les scènes. Codex garde les images et les autres demandes de texte.
export type Writer = 'claude' | 'chatgpt';
export const writers = ['claude', 'chatgpt'] as const;
export const writerName = (writer: Writer) => (writer === 'chatgpt' ? 'ChatGPT' : 'Claude');
export const writerSite = (writer: Writer): Site => (writer === 'chatgpt' ? 'gpt' : 'claude');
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
/** Moteur des prochaines vidéos. Une demande déjà partie garde le sien. */
export const moteursVideo = ['grok', 'wan', 'magi'] as const;
export type MoteurVideo = (typeof moteursVideo)[number];
/** 480p coûte deux fois moins cher et sert aux essais. Le film se monte en 720p. */
export const definitionsWan = ['480p', '720p'] as const satisfies readonly DefinitionWan[];
type Choice = { model: string; effort: string };
/** Happy Wan enchaîne plusieurs plans dans une même vidéo : ses prochains scénarios ont moins de scènes, plus longues. */
export const scenesLongues = () => settings.moteurVideo === 'wan';
export interface Settings {
  pausedFilms: string[];
  /** Absent tant que rien n’est choisi : une sauvegarde relue sur l’autre système y garde le choix par défaut. */
  writer?: Writer;
  profile: keyof typeof profiles;
  writingChoices: Record<string, Choice>;
  botTemplate: string;
  botRefs: boolean;
  continuity: boolean;
  botTimeout: number;
  moteurVideo: MoteurVideo;
  definitionWan: DefinitionWan;
  folder: string;
  imgTimeout: number;
}
const OLD_TPL =
  "Crée une vidéo à partir de l'image jointe, qui est la toute première image de la vidéo. Durée : {duree} secondes. Format vertical 9:16, 720p. Dialogues en français, prononciation naturelle. Suis exactement le prompt ci-dessous.\n\n{prompt}";
export const DEF: Settings = {
  pausedFilms: [],
  writer: undefined,
  profile: 'balanced',
  writingChoices: {},
  botTemplate: '{prompt}',
  botRefs: true,
  continuity: true,
  botTimeout: 15,
  moteurVideo: 'grok',
  definitionWan: '720p',
  folder: 'Studio',
  imgTimeout: 8,
};

export const settings = $state<Settings>({ ...DEF });
export const delays = [
  { key: 'imgTimeout', kind: 'image', min: 1, max: 30 },
  { key: 'botTimeout', kind: 'vidéo', min: 2, max: 60 },
] as const;
type Delay = (typeof delays)[number]['key'];

export function delayMinutes(key: Delay, value = settings[key]) {
  const { min, max } = key === 'imgTimeout' ? delays[0] : delays[1];
  return Number.isInteger(value) && value >= min && value <= max ? value : DEF[key];
}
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
  ])
    delete s[k]; // theme : réglage retiré en 0.7 (sombre seul)
  Object.assign(settings, DEF, s);
  settings.pausedFilms = Array.isArray(s.pausedFilms) ? s.pausedFilms.filter((id: unknown) => typeof id === 'string') : [];
  for (const { key } of delays) settings[key] = delayMinutes(key);
  if (!Object.hasOwn(profiles, settings.profile)) settings.profile = DEF.profile;
  if (!writers.some((w) => w === settings.writer)) settings.writer = undefined;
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
  const template = settings.botTemplate;
  if (
    typeof template !== 'string' ||
    !template.trim() ||
    template === OLD_TPL ||
    template === 'Scène {scene} — durée {duree} s\n\n{prompt}'
  )
    settings.botTemplate = DEF.botTemplate;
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
  for (const { key } of delays) out[key] = delayMinutes(key);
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
