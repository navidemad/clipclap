import { acp } from './acp';
import { type Package, repliques } from './parse';
import { lirePublication } from './publication';
import { completer } from './radarLecture';
import { parLots } from './radarLots';
import { hashtagsRepris } from './radarTendances';
import { writingTask } from './settings.svelte';

/**
 * Lu dans l'archive locale, sans ouvrir le Radar : pas de réseau, et la visite n'est pas notée à la place du créateur.
 * Sans Radar, la description s'écrit quand même.
 */
async function hashtagsDuRadar() {
  try {
    const { rows, profiles } = await window.studio.radar.archive();
    const textes = await parLots(
      rows.map((x) => x.video),
      (lot) => window.studio.radar.textes(lot),
    );
    return hashtagsRepris(
      rows.map((x) => completer(x, textes[x.video])),
      profiles,
    );
  } catch {
    return [];
  }
}

export async function ecrireTextePublication(pkg: Package, signal: AbortSignal) {
  const consigne = await fetch('/prompt-publication.txt', { signal });
  if (!consigne.ok) throw new Error('Consigne de publication introuvable. Redémarre ClipClap.');
  const { agent, writing } = writingTask('changeWriter');
  const repris = await hashtagsDuRadar();
  const film = {
    titre: pkg.title,
    // Ni la mémoire de la série ni ses secrets : ils finiraient dans la description.
    ...(pkg.serie && { serie: pkg.serie.nom, episode: pkg.serie.episode }),
    // « Framboise, la voleuse, 30 ans » : l'espèce oriente les hashtags, le rôle pourrait révéler la fin.
    personnages: [...new Set(pkg.chars.map((c) => c.desc.split(',')[0].trim()).filter(Boolean))],
    scenes: pkg.scenes.map((s) => ({ titre: s.title, change: s.change, repliques: repliques(s.vid) })),
    ...(repris.length && { hashtagsDuRadar: repris }),
  };
  const { data, cut } = await acp(agent, { writing, text: `${await consigne.text()}\n${JSON.stringify(film)}`, images: [] }, { signal });
  if (cut) throw new Error('Texte reçu incomplet. Relance l’écriture.');
  return lirePublication(data);
}
