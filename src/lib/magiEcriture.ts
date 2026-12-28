import { acp } from './acp';
import { donneesMagi, lirePrompt, type Reference, voixParlees } from './magi';
import type { Package } from './parse';
import { type WritingTask, writingTask } from './settings.svelte';

export async function ecrirePrompt(
  pkg: Package,
  n: number,
  references: Reference[],
  images: string[],
  signal: AbortSignal,
  precedent?: string,
  brouillon?: { writing: WritingTask['writing']; envoye: () => void },
) {
  const scene = pkg.scenes.find((s) => s.n === n);
  if (!scene) throw new Error('Scène introuvable. Rouvre le film.');
  const consigne = await fetch('/prompt-magi.txt', { signal });
  if (!consigne.ok) throw new Error('Consigne vidéo introuvable. Redémarre ClipClap.');
  const { agent, writing } = brouillon ? { agent: 'claude-brouillon' as const, writing: brouillon.writing } : writingTask('packageWriter');
  const text = `${await consigne.text()}\n${JSON.stringify(donneesMagi(pkg, n, references, precedent))}`;
  const { data, cut, suiteBrouillons } = await acp(agent, { writing, text, images }, { signal, started: brouillon?.envoye });
  if (cut) throw new Error('Prompt reçu incomplet : la réponse a été coupée. Relance l’écriture.');
  return { texte: lirePrompt(data, scene, references.length, voixParlees(pkg, scene), scene === pkg.scenes[0]), suiteBrouillons };
}
