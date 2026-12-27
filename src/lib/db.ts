import type { Store, StudioRow } from './indexed';
import * as historique from './indexed';
import { cause } from './platform/electron';
import { BLOC } from './platform/fichiers';
import type { Ligne, Media, Mode, Prise, Projets } from './platform/projets';
import { digest, pendingSettings } from './studioArchive';

export { projectNameKey } from './indexed';
export type { Store, StudioRow };

let bureau: Projets | undefined;
const references = new WeakMap<Blob, Media>();

async function decrire(blob: Blob): Promise<Media> {
  const connu = references.get(blob);
  if (connu) return connu;
  if (!(blob instanceof Blob)) throw new Error('Un média est illisible. Garde ton ancienne installation.');
  const id = Array.from(await digest(blob), (n) => n.toString(16).padStart(2, '0')).join('');
  const meta = { id, taille: blob.size, type: blob.type, ...(blob instanceof File && { nom: blob.name, modifie: blob.lastModified }) };
  references.set(blob, meta);
  return meta;
}

async function copier(p: Projets, m: Media, blob: Blob) {
  const cle = await p.ouvrir(m);
  if (!cle) return;
  try {
    for (let n = 0; n < m.taille; n += BLOC) await p.bloc(cle, new Uint8Array(await blob.slice(n, n + BLOC).arrayBuffer()));
    await p.terminer(cle, false);
  } catch (e) {
    await p.terminer(cle, true).catch(() => {});
    throw e;
  }
}

// Capturer les métadonnées synchroniquement, avant que l'interface ne puisse modifier la scène.
function instantane(lignes: StudioRow[]) {
  return lignes.map(([magasin, cle, v]) => {
    if (magasin === 'media') return [magasin, cle, v as Blob] as const;
    const valeur = cle === '__outDir' && v ? { name: (v as { name: string }).name } : v;
    const texte = JSON.stringify(valeur);
    if (texte === undefined) throw new Error('Données de projet illisibles.');
    return [magasin, cle, texte] as const;
  });
}

async function enregistrer(p: Projets, lignes: StudioRow[], mode: Mode, retraits: string[] = [], prises: Prise[] = []) {
  const contenu = instantane(lignes);
  const plan: Ligne[] = [];
  const copies = new Map<string, [Media, Blob]>();
  const urls = new Map<string, string>();
  for (const [magasin, cle, v] of contenu) {
    if (magasin === 'media') {
      const meta = await decrire(v);
      plan.push(['media', cle, meta]);
      urls.set(cle, '/media/' + meta.id);
      copies.set(meta.id, [meta, v]);
    } else plan.push([magasin, cle, v]);
  }
  const manquants = mode === 'migration' ? await p.preparer(plan) : copies.keys();
  for (const id of manquants) {
    const copie = copies.get(id);
    if (!copie) throw new Error('Inventaire de médias incomplet. Redémarre ClipClap.');
    await copier(p, ...copie);
  }
  await p.valider(plan, mode, retraits, prises);
  return urls;
}

export async function openDB() {
  const p = globalThis.window?.studio?.projets;
  if (!p) {
    if (globalThis.location?.protocol === 'studio:') throw new Error('Le moteur ne répond pas. Redémarre ClipClap.');
    return historique.openDB();
  }
  if (!(await p.active())) {
    await historique.openDB();
    try {
      const lignes = await historique.snapshotStudio();
      const attente = lignes.find(([s, k]) => s === 'state' && k === pendingSettings)?.[2] as
        | { local: Record<string, unknown> }
        | undefined;
      if (attente) await window.studio.stockage.ecrire(attente.local);
      await enregistrer(p, lignes, 'migration');
    } catch (e) {
      throw cause(e);
    } finally {
      historique.fermer();
    }
  }
  bureau = p;
}

async function decoder(valeur: Media | string | undefined) {
  if (valeur === undefined) return;
  if (typeof valeur === 'string') return JSON.parse(valeur);
  const m = valeur;
  const reponse = await fetch('/media/' + m.id);
  if (!reponse.ok) throw new Error('Média absent. Vérifie le disque.');
  const source = await reponse.blob();
  if (source.size !== m.taille) throw new Error('Média incomplet. Vérifie le disque.');
  const blob =
    m.nom !== undefined ? new File([source], m.nom, { type: m.type, lastModified: m.modifie }) : source.slice(0, m.taille, m.type);
  references.set(blob, m);
  return blob;
}

export function get<T = unknown>(st: Store, k: string): Promise<T | undefined> {
  const p = bureau;
  return p ? suite.then(() => p.lire(st, k)).then(decoder) : historique.get<T>(st, k);
}
export function keys(st: Store) {
  const p = bureau;
  return p ? suite.then(() => p.cles(st)) : historique.keys(st);
}
export function deleteProject(cle: string) {
  const p = bureau;
  if (!p) return historique.deleteProject(cle);
  return serialiser(() => p.supprimer(cle));
}
export const put = (st: Store, k: string, v: unknown) => commit([[st, k, v]]);

let suite: Promise<void> = Promise.resolve();
export const attendreEcritures = () => suite;
function serialiser<T>(f: () => Promise<T>) {
  const resultat = suite.then(f).catch((e) => {
    throw cause(e);
  });
  suite = resultat.then(
    () => {},
    () => {},
  );
  return resultat;
}
export function commit(lignes: StudioRow[], mode: 'save' | 'restore' = 'save', retraits: string[] = [], prises: Prise[] = []) {
  const p = bureau;
  if (!p) return historique.commit(lignes, mode, retraits);
  // Les Blob sont immuables. Conserver leur identité permet à decrire de retrouver l'empreinte déjà calculée.
  const copie = lignes.map(([m, k, v]): StudioRow => [m, k, m === 'media' ? v : structuredClone(v)]);
  return serialiser(() => enregistrer(p, copie, mode, retraits, prises));
}
// Les originaux immuables sont lus pendant l'écriture du fichier, pas pendant l'inventaire.
export async function snapshotStudio(signal: AbortSignal): Promise<StudioRow[]> {
  if (!bureau) return historique.snapshotStudio();
  await suite;
  signal.throwIfAborted();
  const lignes = await bureau.instantane();
  signal.throwIfAborted();
  return lignes.map(([s, k, v]) => [s, k, typeof v === 'string' ? JSON.parse(v) : v]);
}
