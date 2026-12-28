import { type Bilan, coutFilm } from './bilan.ts';
import type { Mix } from './mix.ts';
import type { Publication } from './publication.ts';

type Scenario = { id: string; title: string; origin: string; added: number; draftId?: string; scenes?: number[]; html: string };
type Etat = {
  jobs?: Record<string, { st?: string; sent?: number; pendingResult?: boolean }>;
  stale?: Record<string, boolean>;
  exported?: number;
  mix?: Mix;
  mixAt?: number;
  bilan?: Bilan;
  publie?: number;
  publication?: Publication;
  clipSeconds?: Record<string, number>;
};
export type SourceCourte = {
  id?: string;
  idea?: string;
  desc?: string;
  url?: string;
  author?: string;
  at?: number;
  phase?: string;
  bible?: { nom?: string; episode?: number };
};
export type FicheFilm = ReturnType<typeof ficheFilm>;
export type Catalogue = { films: FicheFilm[]; brouillons: ReturnType<typeof ficheBrouillon>[]; partagees: string[] };

const ENTITES: Record<string, string> = { amp: '&', lt: '<', gt: '>', nbsp: ' ' };
/** Série et épisode écrits sous le titre d'un scénario, comme `parsePackage` les lit : le moteur n'a pas de DOM. */
export function enteteSerie(html = ''): { nom?: string; episode?: number } {
  const titre = /<h1\b/i.test(html) ? 1 : 2;
  const entete = html.split(new RegExp(`<h${titre}\\b`, 'i'))[1]?.split(new RegExp(`<h${titre + 1}\\b`, 'i'))[0] ?? '';
  const lignes = Array.from(entete.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi), ([, texte]) =>
    texte
      .replace(/<[^>]+>/g, '')
      .replace(/&(amp|lt|gt|nbsp);/g, (_, nom) => ENTITES[nom])
      .replace(/\s+/g, ' ')
      .trim(),
  );
  const lire = (motif: RegExp) => lignes.map((l) => l.match(motif)?.[1]).find(Boolean);
  const nom = lire(/^Série\s*:\s*(.+)$/);
  const episode = lire(/^Épisode\s*:\s*([1-9]\d{0,7})$/) ?? lire(/^Parties?\s*:\s*(?:Partie\s+)?([1-9]\d{0,7})\b/i);
  return { ...(nom && { nom }), ...(episode && { episode: Number(episode) }) };
}

/** Scènes bout à bout, avant la coupe des blancs. Une scène pas encore mesurée laisse la durée inconnue. */
function dureeDesScenes(scenes: number[] = [], secondes: Record<string, number> = {}) {
  const durees = scenes.map((n) => secondes[`video:${n}`]);
  return durees.length && durees.every((d) => d > 0) ? durees.reduce((t, d) => t + d, 0) : undefined;
}

// Même calcul pour l'aperçu IndexedDB et la bibliothèque du moteur. Seuls les anciens
// scénarios sans liste de scènes ont encore besoin du texte pour retrouver leurs numéros.
export function ficheFilm(
  p: Scenario,
  etat: Etat | undefined,
  sorties: string[],
  nom?: string,
  image?: (out: string) => string | undefined,
) {
  const { id, title, origin, added, draftId, scenes } = p;
  const disponibles = new Set(sorties.filter((out) => !etat?.stale?.[out]));
  const problems = Object.entries(etat?.jobs ?? {}).filter(([id, s]) => {
    if ((s.st === 'run' && s.sent) || (s.st === 'err' && s.pendingResult)) return true;
    if (s.st !== 'err' && s.st !== 'blocked') return false;
    return !disponibles.has(id.replace(/^img:/, 'scene:').replace(/^vid:/, 'video:'));
  }).length;
  const sheets = [...disponibles].filter((out) => /^char:[^:]+$/.test(out));
  const mini = disponibles.has('mini');
  const out = imageDuFilm(mini, sheets);
  return {
    id,
    title: nom || title,
    origin,
    added,
    draftId,
    scenes,
    html: scenes ? undefined : p.html,
    sheets,
    mini,
    vignette: out ? image?.(out) : undefined,
    videos: [...disponibles].filter((out) => /^video:\d+$/.test(out)),
    problems,
    exported: !!etat?.exported,
    mix: etat?.mix,
    mixAt: etat?.mixAt,
    cout: coutFilm(etat?.bilan),
    scenario: title,
    serie: enteteSerie(p.html),
    publie: etat?.publie,
    texte: etat?.publication?.description,
    duree: dureeDesScenes(scenes, etat?.clipSeconds),
  };
}

export function ficheBrouillon(key: string, d: SourceCourte, nom?: string) {
  const { idea, desc, url, author, at, phase } = d;
  return { key, idea, desc, url, author, at, phase, nom, serie: d.bible && { nom: d.bible.nom, episode: d.bible.episode } };
}

export function imageDuFilm(mini: boolean | undefined, planches: string[] = []): string | undefined {
  return mini ? 'mini' : [...planches].sort()[0];
}
