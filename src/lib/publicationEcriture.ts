import { acp } from './acp';
import { type Package, repliques } from './parse';
import { lirePublication } from './publication';
import { writingTask } from './settings.svelte';

export async function ecrireTextePublication(pkg: Package, signal: AbortSignal) {
  const consigne = await fetch('/prompt-publication.txt', { signal });
  if (!consigne.ok) throw new Error('Consigne de publication introuvable. Redémarre ClipClap.');
  const { agent, writing } = writingTask('changeWriter');
  const film = {
    titre: pkg.title,
    // Ni la mémoire de la série ni ses secrets : ils finiraient dans la description.
    ...(pkg.serie && { serie: pkg.serie.nom, episode: pkg.serie.episode }),
    scenes: pkg.scenes.map((s) => ({ titre: s.title, change: s.change, repliques: repliques(s.vid) })),
  };
  const { data, cut } = await acp(agent, { writing, text: `${await consigne.text()}\n${JSON.stringify(film)}`, images: [] }, { signal });
  if (cut) throw new Error('Texte reçu incomplet. Relance l’écriture.');
  return lirePublication(data);
}
