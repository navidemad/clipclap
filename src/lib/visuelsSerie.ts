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
  /** Personnage de la série que le dernier épisode ne montre pas : sa planche attend son retour. */
  absent?: true;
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
        (v.absent === undefined || v.absent === true) &&
        (v.affiche === undefined || (typeof v.affiche === 'string' && !!v.affiche.trim())),
    )
  );
}
export interface Film {
  id: string;
  pkg: Package;
}
type Etat = { imagesApproved?: boolean; stale?: Record<string, boolean>; affiche?: string; thumbnail?: Thumbnail };
const lireMedia = (id: string, cle: string) => get<Blob>('media', id + ':' + cle).catch(() => undefined);

/**
 * Dernière planche validée de chaque personnage, du film le plus récent au plus ancien. Un personnage absent d’un épisode
 * revient ainsi avec le même visage. `gardees` vient du brouillon du dernier film : elles survivent à un épisode supprimé.
 */
async function planchesSerie(films: Film[], gardees: Visuel[]) {
  const planches = new Map<string, Visuel>();
  const perimees = new Set<string>();
  for (const { id, pkg } of films) {
    const etat = await get<Etat>('state', id);
    for (const { name } of pkg.chars) {
      const nom = norm(name);
      const cle = 'char:' + nom;
      if (!nom || planches.has(nom) || perimees.has(nom) || pkg.chars.filter((x) => norm(x.name) === nom).length !== 1) continue;
      // Sa fiche a changé depuis : une planche plus ancienne lui rendrait l’apparence que le créateur a quittée.
      if (etat?.stale?.[cle]) perimees.add(nom);
      const planche = etat?.imagesApproved && !perimees.has(nom) && (await lireMedia(id, cle));
      const data = planche && (await toData(planche));
      if (data && image.test(data)) planches.set(nom, { nom: name, data });
    }
  }
  for (const { nom, data } of gardees) {
    const cle = norm(nom ?? '');
    if (nom && cle && !planches.has(cle) && !perimees.has(cle)) planches.set(cle, { nom, data });
  }
  return planches;
}

// Figer les références du montage courant. La suite doit survivre à la suppression de l’original.
export async function visuelsSerie(id: string, p: Package, avant: Film[] = [], gardees: Visuel[] = []) {
  const state = await get<Etat>('state', id);
  const lire = async (cle: string) => (state?.stale?.[cle] ? undefined : lireMedia(id, cle));
  const presents = new Set(p.chars.map((c) => norm(c.name)));
  const planches = [...(await planchesSerie([{ id, pkg: p }, ...avant.toReversed()], gardees))];
  const refs: Visuel[] = planches.filter(([nom]) => presents.has(nom)).map(([, v]) => v);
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
  // En dernier : si la demande déborde, ceux du dernier épisode partent d’abord.
  for (const [nom, v] of planches) if (!presents.has(nom)) refs.push({ ...v, absent: true });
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
