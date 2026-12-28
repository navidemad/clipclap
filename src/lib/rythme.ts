import { acp } from './acp';
import { nomScenes } from './controles';
import { dialogueCheck } from './dialogueCheck';
import { revisedPrompt, spoken } from './dialogueEdit';
import { rythmeParle, type Scene } from './parse';
import { writingTask } from './settings.svelte';

type Parlee = Pick<Scene, 'n' | 'vid' | 'dur' | 'realisation'>;
export interface EcartRythme {
  scene: Parlee;
  allure: 'vite' | 'lent';
  mots: { min: number; max: number };
}

/** Scènes dont le texte ne tient pas dans leur durée, ou y laisse un silence. */
export function ecartsRythme(scenes: Parlee[]): EcartRythme[] {
  return scenes.flatMap((scene) => {
    const { allure, mots } = dialogueCheck(scene);
    return allure && mots ? [{ scene, allure, mots }] : [];
  });
}

export function phraseRythme(ecarts: Pick<EcartRythme, 'scene' | 'allure'>[]) {
  const phrase = (allure: EcartRythme['allure'], adverbe: string) => {
    const ns = ecarts.filter((e) => e.allure === allure).map((e) => e.scene.n);
    const nom = nomScenes(ns);
    return ns.length ? [`${nom[0].toUpperCase()}${nom.slice(1)} ${ns.length > 1 ? 'parlent' : 'parle'} trop ${adverbe}.`] : [];
  };
  return [...phrase('vite', 'vite'), ...phrase('lent', 'lentement')].join(' ');
}

/** Sous l’éditeur de répliques : les mots, le temps qui reste une fois gestes et silences ôtés, et l’alerte d’avant paiement. */
export function paroleScene(scene: Parlee) {
  const { count, lines, allure } = dialogueCheck(scene);
  const temps = Math.max(0, scene.dur - (rythmeParle(scene.vid, lines.length)?.reserve ?? 0));
  return {
    resume: `${count} mot${count > 1 ? 's' : ''} à dire en ${temps.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} s environ`,
    alerte: allure === 'vite' ? phraseRythme([{ scene, allure }]) : '',
  };
}

export function demandeRythme(consigne: string, ecarts: EcartRythme[], scenes: Parlee[]) {
  const a_ajuster = ecarts.map(({ scene, allure, mots }) => {
    const i = scenes.findIndex((s) => s.n === scene.n);
    return {
      n: scene.n,
      duree: `${scene.dur} s`,
      allure,
      mots: `${mots.min} à ${mots.max}`,
      repliques: spoken(scene.vid),
      autour: { avant: spoken(scenes[i - 1]?.vid ?? ''), apres: spoken(scenes[i + 1]?.vid ?? '') },
    };
  });
  return `${consigne}\n${JSON.stringify({ a_ajuster })}`;
}

const indications = (lignes: string[]) => lignes.flatMap((l) => l.match(/\([^)]*\)/g) ?? []).join('|');
/** Une proposition n’est gardée que si l’app vérifie qu’elle règle l’écart. Les scènes sans proposition sûre se corrigent à la main. */
export function lireRythme(reponse: string, ecarts: EcartRythme[]): Record<number, string[]> {
  let recues: unknown;
  try {
    recues = JSON.parse(reponse.trim().replace(/^```(?:json)?\s*|\s*```$/g, '')).scenes;
  } catch {
    recues = undefined;
  }
  if (!Array.isArray(recues)) throw new Error('Proposition illisible. Réessaie, ou corrige les répliques toi-même.');
  const sures = ecarts.flatMap(({ scene }) => {
    const lignes: unknown = recues.find((r) => r?.n === scene.n)?.repliques;
    const avant = spoken(scene.vid);
    if (!Array.isArray(lignes) || lignes.length !== avant.length) return [];
    if (!lignes.every((l): l is string => typeof l === 'string' && !!l.trim() && !/[\r\n"“”«»]/.test(l))) return [];
    const texte = lignes.map((l) => l.trim());
    const vid = revisedPrompt(scene.vid, texte);
    // Un texte qui casse le format de la réplique ne se relit pas à l’identique.
    if (JSON.stringify(spoken(vid)) !== JSON.stringify(texte) || indications(avant) !== indications(texte)) return [];
    const { issues: remarques } = dialogueCheck(scene);
    const { allure, issues } = dialogueCheck({ ...scene, vid });
    // Régler un écart en créant une autre remarque ne règle rien.
    return allure || issues.some((i) => !remarques.includes(i)) ? [] : [[scene.n, texte] as const];
  });
  return Object.fromEntries(sures);
}

/** L’IA d’écriture reçoit seulement les répliques et les durées. Compte pour une demande sur l’abonnement. */
export async function proposerRythme(ecarts: EcartRythme[], scenes: Parlee[], signal: AbortSignal) {
  const consigne = await fetch('/prompt-rythme.txt', { signal });
  if (!consigne.ok) throw new Error('Consigne introuvable. Redémarre ClipClap.');
  const { agent, writing } = writingTask('changeWriter');
  const { data, cut } = await acp(agent, { writing, text: demandeRythme(await consigne.text(), ecarts, scenes), images: [] }, { signal });
  if (cut) throw new Error('Proposition reçue incomplète. Réessaie, ou corrige les répliques toi-même.');
  return lireRythme(data, ecarts);
}
