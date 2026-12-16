export type Writer = 'claude' | 'chatgpt';
export const writerName = (writer: Writer) => (writer === 'chatgpt' ? 'ChatGPT' : 'Claude');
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
type Choice = { model: string; effort: string };
const writerAgent = (writer: Writer) => (writer === 'chatgpt' ? 'codex-text' : 'claude');
export interface Settings {
  adaptationWriter: Writer;
  packageWriter: Writer;
  changeWriter: Writer | 'same';
  profile: keyof typeof profiles;
  writingChoices: Record<string, Choice>;
  botTemplate: string;
  botRefs: boolean;
  continuity: boolean;
  botTimeout: number;
  folder: string;
  imgTimeout: number;
}
const OLD_TPL =
  "Crée une vidéo à partir de l'image jointe, qui est la toute première image de la vidéo. Durée : {duree} secondes. Format vertical 9:16, 720p. Dialogues en français, prononciation naturelle. Suis exactement le prompt ci-dessous.\n\n{prompt}";
export const DEF: Settings = {
  adaptationWriter: 'claude',
  packageWriter: 'claude',
  changeWriter: 'same',
  profile: 'balanced',
  writingChoices: {},
  botTemplate: 'Scène {scene} — durée {duree} s\n\n{prompt}',
  botRefs: true,
  continuity: true,
  botTimeout: 15,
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
export function selectedWriter(step: Step) {
  const value = settings[step];
  return value === 'same' ? settings.adaptationWriter : value;
}
export const usesWriter = (writer: Writer) => steps.some(([step]) => selectedWriter(step) === writer);
export const strictAgent = (writer: Writer) => (writer === 'claude' ? 'claude-write' : 'codex-write');
const choiceKey = (step: Step) => `${step}:${selectedWriter(step)}`;
export const choice = (step: Step): Choice => settings.writingChoices[choiceKey(step)] ?? { model: '', effort: '' };
export function setChoice(step: Step, model: string, effort = '') {
  settings.writingChoices = { ...settings.writingChoices, [choiceKey(step)]: { model, effort } };
}

// Un instantané par tâche. Les suites du scénario doivent conserver les mêmes choix.
export function writingTask(step: Step) {
  const writer = selectedWriter(step);
  const profile = settings.profile;
  const agent = profile === 'balanced' ? writerAgent(writer) : strictAgent(writer);
  const target = profile === 'quality' ? 'high' : profile === 'eco' || step === 'changeWriter' ? 'low' : 'medium';
  const writing = profile === 'custom' ? { ...choice(step), target } : { target };
  return { writer, agent, writing } as const;
}
export type WritingTask = ReturnType<typeof writingTask>;

/** Modèles livrés avec le Studio. */
export const files = $state({ imagine: '', thumbnail: '' });

export async function loadSettings() {
  const thumbnail = await fetch('/prompt-miniature.txt');
  if (!thumbnail.ok) throw new Error('Modèle de miniature introuvable. Redémarre le Studio.');
  files.thumbnail = (await thumbnail.text()).trim();
  const imagine = await fetch('/prompt-imagine.txt');
  if (!imagine.ok) throw new Error('Consigne Grok Imagine introuvable. Redémarre le Studio.');
  files.imagine = (await imagine.text()).trim();
  const o = await window.studio.stockage.lire('settings');
  const s = (o.settings || {}) as Partial<Settings> & Record<string, unknown>;
  for (const k of [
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
  for (const { key } of delays) settings[key] = delayMinutes(key);
  for (const key of ['adaptationWriter', 'packageWriter', 'changeWriter'] as const) {
    if (settings[key] !== 'chatgpt' && settings[key] !== 'claude') {
      if (key === 'changeWriter') settings.changeWriter = DEF.changeWriter;
      else settings[key] = DEF[key];
    }
  }
  if (!Object.hasOwn(profiles, settings.profile)) settings.profile = DEF.profile;
  settings.writingChoices = {};
  for (const [step] of steps) {
    for (const writer of ['claude', 'chatgpt']) {
      const key = `${step}:${writer}`;
      const item = s.writingChoices?.[key];
      if (item && typeof item.model === 'string' && typeof item.effort === 'string') {
        settings.writingChoices[key] = { model: item.model, effort: item.effort };
      }
    }
  }
  if (settings.botTemplate === OLD_TPL || settings.botTemplate === '{prompt}' || !String(settings.botTemplate).trim())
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
