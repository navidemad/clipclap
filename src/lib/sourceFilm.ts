import { get, keys } from './db';
import type { Draft } from './draft.svelte';
import type { StoredPkg } from './production.svelte';
import { sourceLines } from './traduction';

/** Transcription d’une variante tirée d’un film sans source : ses scènes et ses répliques. */
export const FILM_SCRIPT = 'Scénario du film';

/** Brouillon d’où vient un film. Un ancien film n’a pas d’identifiant de source. Un titre, même unique, ne suffit pas. */
export async function brouillonDuFilm(film: StoredPkg): Promise<Draft | undefined> {
  if (film.draftId) return (await get<Draft>('state', `draft:${film.draftId}`)) ?? undefined;
  if (film.origin !== 'claude' && film.origin !== 'chatgpt') return;
  let match: Draft | undefined;
  for (const k of await keys('state')) {
    if (!/^draft:[^:]+$/.test(k)) continue;
    const candidate = await get<Draft>('state', k);
    if (candidate?.pkgHtml !== film.html) continue;
    if (match) return;
    match = candidate;
  }
  return match;
}

/** Vidéo source d’un brouillon : une adresse dans l’app, le fichier lui-même dans l’aperçu. */
export async function videoDuBrouillon(id: string): Promise<Blob | string | null> {
  const cle = `draft:${id}:video`;
  const bureau = window.studio?.projets;
  if (!bureau) return (await get<Blob>('media', cle)) ?? null;
  const media = await bureau.lire('media', cle);
  return media && typeof media === 'object' ? `/media/${media.id}` : null;
}

export interface SourceFilm {
  origine: string;
  brouillon?: Draft;
  video: Blob | string | null;
}
export async function lireSource(id: string): Promise<SourceFilm> {
  const film = await get<StoredPkg>('pkgs', id);
  if (!film) throw new Error('Film introuvable');
  const lu = await brouillonDuFilm(film);
  // Les premiers brouillons n’avaient ni images clés ni réglages.
  const brouillon = lu && { ...lu, transcript: lu.transcript ?? '', frames: lu.frames ?? [], options: lu.options ?? [] };
  return { origine: film.origin, brouillon, video: brouillon ? await videoDuBrouillon(brouillon.id) : null };
}

/** Ce que la page Source annonce : d’où part le film, et ce qui manque quand l’origine n’est plus là. */
export function presenterSource({ origine, brouillon: d, video }: SourceFilm): { titre: string; aide: string } {
  if (!d)
    return origine === 'claude' || origine === 'chatgpt'
      ? { titre: 'Source introuvable', aide: 'Le projet de départ n’est plus sur cet ordinateur. Le scénario, lui, est complet.' }
      : { titre: 'Scénario importé', aide: 'Ce film part d’un scénario déjà écrit. Il ne contient pas de vidéo d’origine.' };
  if (d.bible) return { titre: `${d.bible.nom} · Épisode ${d.bible.episode}`, aide: 'Ce film continue une série, à partir de cette idée.' };
  if (d.idea != null) return { titre: 'Idée originale', aide: 'Ce film part de ton idée, sans vidéo à adapter.' };
  if (d.tsource === FILM_SCRIPT)
    return { titre: 'Variante d’un film', aide: 'Ce film reprend les scènes et les répliques d’un autre film.' };
  if (d.url)
    return {
      titre: d.author ? `Vidéo TikTok de @${d.author}` : 'Vidéo TikTok',
      aide: video ? 'La vidéo que ce film adapte.' : 'La vidéo n’a pas été enregistrée. Ouvre-la sur TikTok pour la revoir.',
    };
  if (video || d.frames.length) return { titre: 'Vidéo importée', aide: 'La vidéo que ce film adapte.' };
  return { titre: 'Texte de départ', aide: 'Ce film part d’un texte, sans vidéo.' };
}

export interface Fiche {
  phrase: string;
  lignes: { nom: string; valeur: string }[];
  notes: string[];
}
const NOMS: Record<string, string> = { moteur: 'Thème', durée: 'Durée prévue' };
/** En-tête du scénario rangé en libellés et valeurs. Une ligne sans libellé reste une note. */
export function ficheScenario(meta: string[]): Fiche {
  const fiche: Fiche = { phrase: '', lignes: [], notes: [] };
  for (const ligne of meta) {
    const [, brut, valeur] = ligne.match(/^[^\p{L}]*(\p{L}[^:]{1,39}?)\s*:\s*(.+)$/u) ?? [];
    if (!brut) {
      if (ligne.trim()) fiche.notes.push(ligne.trim());
      continue;
    }
    const nom = brut.toLocaleLowerCase('fr');
    if (nom === 'en une phrase') fiche.phrase = valeur;
    else if (nom === 'parties' && /^STANDALONE$/i.test(valeur)) fiche.lignes.push({ nom: 'Parties', valeur: 'Une seule' });
    else fiche.lignes.push({ nom: NOMS[nom] ?? nom[0].toLocaleUpperCase('fr') + nom.slice(1), valeur });
  }
  return fiche;
}

export interface Parole {
  debut?: number;
  texte: string;
}
/** Répliques de la source, avec leur moment quand les sous-titres correspondent encore au texte. */
export function paroles(d: Pick<Draft, 'transcript' | 'sourceCues' | 'translation'>) {
  const lignes = sourceLines(d.transcript, d.sourceCues);
  const cales = d.sourceCues?.length === lignes.length && d.sourceCues.every((c, i) => c.text === lignes[i]) ? d.sourceCues : undefined;
  const ranger = (textes: string[]): Parole[] => textes.map((texte, i) => ({ debut: cales?.[i].start, texte }));
  const t = d.translation;
  const traduites = t && t.source === JSON.stringify(lignes) && t.lines.length === lignes.length ? t.lines : undefined;
  return { original: ranger(lignes), francais: traduites && ranger(traduites) };
}
