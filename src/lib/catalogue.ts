import { type Bilan, coutFilm } from './bilan.ts';
import type { Mix } from './mix.ts';

type Scenario = { id: string; title: string; origin: string; added: number; draftId?: string; scenes?: number[]; html: string };
type Etat = {
  jobs?: Record<string, { st?: string; sent?: number; pendingResult?: boolean }>;
  stale?: Record<string, boolean>;
  exported?: number;
  mix?: Mix;
  mixAt?: number;
  bilan?: Bilan;
};
export type SourceCourte = { id?: string; idea?: string; desc?: string; url?: string; author?: string; at?: number; phase?: string };
export type FicheFilm = ReturnType<typeof ficheFilm>;
export type Catalogue = { films: FicheFilm[]; brouillons: ReturnType<typeof ficheBrouillon>[]; partagees: string[] };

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
  };
}

export function ficheBrouillon(key: string, d: SourceCourte, nom?: string) {
  const { idea, desc, url, author, at, phase } = d;
  return { key, idea, desc, url, author, at, phase, nom };
}

export function imageDuFilm(mini: boolean | undefined, planches: string[] = []): string | undefined {
  return mini ? 'mini' : [...planches].sort()[0];
}
