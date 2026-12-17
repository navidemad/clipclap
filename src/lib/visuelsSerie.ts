import { get, type StudioRow } from './db';
import { continuityFrame } from './frames';
import { norm, type Package } from './parse';
import { toData } from './util';

export interface Visuel {
  nom?: string;
  data: string;
}
const image = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/;
export function visuelsValides(valeur: unknown): valeur is Visuel[] {
  return (
    Array.isArray(valeur) &&
    new Set(valeur.map((v) => v?.nom)).size === valeur.length &&
    valeur.every((v) => typeof v?.data === 'string' && image.test(v.data) && (v.nom === undefined || typeof v.nom === 'string'))
  );
}
// Figer les références du montage courant. La suite doit survivre à la suppression de l’original.
export async function visuelsSerie(id: string, p: Package) {
  const state = await get<{ imagesApproved?: boolean; stale?: Record<string, boolean> }>('state', id);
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
  return refs.length ? refs : undefined;
}
export function reprendreVisuels(p: Package, refs: Visuel[]): StudioRow[] {
  const rows: StudioRow[] = [];
  for (const { nom, data } of refs) {
    // Pas d'association par nom partiel, ni de remplacement d'une nouvelle identité.
    if (nom !== undefined && (!norm(nom) || p.chars.filter((c) => norm(c.name) === norm(nom)).length !== 1)) continue;
    const cle = nom === undefined ? 'episode' : 'char:' + norm(nom);
    const type = data.slice(5, data.indexOf(';'));
    const bytes = Uint8Array.from(atob(data.slice(data.indexOf(',') + 1)), (c) => c.charCodeAt(0));
    rows.push(['media', p.id + ':' + cle, new Blob([bytes], { type })]);
  }
  return rows;
}
