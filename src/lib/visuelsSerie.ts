import { get, type StudioRow } from './db';
import { continuityFrame } from './frames';
import { norm, type Package, thumbnailFields } from './parse';
import { couleurDe, couleurValide, type Thumbnail } from './thumbnail';
import { toData } from './util';

export interface Visuel {
  nom?: string;
  /** Titre écrit sur l’affiche de la série. Absent des planches et du dernier plan. */
  affiche?: string;
  /** Couleur de la série choisie par le créateur, avec l’affiche. Un ancien brouillon n’en a pas (`couleurSerie`). */
  couleur?: string;
  data: string;
}
const image = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/;
export function visuelsValides(valeur: unknown): valeur is Visuel[] {
  return (
    Array.isArray(valeur) &&
    new Set(valeur.map((v) => (v?.affiche === undefined ? v?.nom : 'affiche:'))).size === valeur.length &&
    valeur.every(
      (v) =>
        typeof v?.data === 'string' &&
        image.test(v.data) &&
        (v.nom === undefined || typeof v.nom === 'string') &&
        (v.affiche === undefined || (typeof v.affiche === 'string' && !!v.affiche.trim())),
    )
  );
}
// Figer les références du montage courant. La suite doit survivre à la suppression de l’original.
export async function visuelsSerie(id: string, p: Package) {
  const state = await get<{ imagesApproved?: boolean; stale?: Record<string, boolean>; affiche?: string; thumbnail?: Thumbnail }>(
    'state',
    id,
  );
  const lire = async (cle: string) => (state?.stale?.[cle] ? undefined : get<Blob>('media', id + ':' + cle).catch(() => undefined));
  const refs: Visuel[] = [];
  if (state?.imagesApproved)
    for (const c of p.chars) {
      if (!norm(c.name) || p.chars.filter((x) => norm(x.name) === norm(c.name)).length !== 1) continue;
      const planche = await lire('char:' + norm(c.name));
      if (planche) {
        const data = await toData(planche);
        if (image.test(data)) refs.push({ nom: c.name, data });
      }
    }
  const fin = p.scenes.at(-1);
  if (fin) {
    const video = await lire('video:' + fin.n);
    const data = video && (await continuityFrame(video, 1));
    if (data) refs.push({ data });
  }
  // Repartir toujours de la première affiche : redessinée d’épisode en épisode, elle se déformerait peu à peu.
  const reprise = state?.thumbnail?.neuve ? undefined : state?.affiche;
  const affiche = (reprise && (await lire('affiche'))) || (await lire('mini'));
  if (affiche) {
    const mini = p.others.find((o) => /MINIATURE/i.test(o.title))?.prompts[0] ?? '';
    const titre = reprise || state?.thumbnail?.title || thumbnailFields(p, mini, []).options.title;
    const data = await toData(affiche);
    const couleur = couleurDe(state?.thumbnail?.idee);
    if (titre.trim() && image.test(data)) refs.push({ affiche: titre, ...(couleur && { couleur }), data });
  }
  return refs.length ? refs : undefined;
}
/** Une archive vient de n’importe où : une couleur qui n’est pas un code à six chiffres est ignorée, le reste se lit. */
export const couleurSerie = (refs: Visuel[]) => {
  const couleur = refs.find((v) => v.affiche !== undefined)?.couleur;
  return couleurValide(couleur) ? couleur : undefined;
};
export function reprendreVisuels(p: Package, refs: Visuel[]): StudioRow[] {
  const rows: StudioRow[] = [];
  for (const { nom, affiche, data } of refs) {
    // Pas d'association par nom partiel, ni de remplacement d'une nouvelle identité.
    if (nom !== undefined && (!norm(nom) || p.chars.filter((c) => norm(c.name) === norm(nom)).length !== 1)) continue;
    const cle = affiche !== undefined ? 'affiche' : nom === undefined ? 'episode' : 'char:' + norm(nom);
    const type = data.slice(5, data.indexOf(';'));
    const bytes = Uint8Array.from(atob(data.slice(data.indexOf(',') + 1)), (c) => c.charCodeAt(0));
    rows.push(['media', p.id + ':' + cle, new Blob([bytes], { type })]);
  }
  return rows;
}
