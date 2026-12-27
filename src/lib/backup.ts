import { lireBilan } from './bilan';
import { type PromptMagi, promptsValides } from './magi';
import { checkedMix, type Mix } from './mix';
import type { PkgState, StoredPkg } from './production.svelte';
import { type Publication, publicationValide } from './publication';
import { type MoteursVideo, moteurValide } from './tabs';
import { takeSource } from './takes';
import { PROPOSITIONS_MAX, type Thumbnail, validThumbnail } from './thumbnail';
import { fits, type Timing } from './timing';

type Regle<T> =
  /** Suit le film. `lire` contrôle la valeur : un fichier `.studio` peut venir de n’importe où. */
  | { lire: (valeur: unknown) => T }
  /** Suit chaque fichier du film, sous ce nom dans sa ligne du manifeste. */
  | { fichier: string; lire: (valeur: unknown, cle: string) => T[keyof T] }
  /** Ne part pas, et pourquoi. */
  | { exclu: string };
type Regles<T> = { [K in keyof Required<T>]: Regle<NonNullable<T[K]>> };

const invalide = () => new Error('Sauvegarde illisible ou incomplète. Choisis un autre fichier .studio.');
function controler<T>(valeur: unknown, ok: boolean, lu = valeur as T) {
  if (!ok) throw invalide();
  return lu;
}

/**
 * Ce que devient chaque donnée d’un film dans un fichier `.studio`. Une donnée ajoutée à `PkgState` ou à `StoredPkg` sans
 * règle ici ne compile pas : elle se perdait en silence à la restauration.
 */
const REGLES_ETAT = {
  bilan: { lire: lireBilan },
  mix: { lire: (v: unknown) => checkedMix(v as Mix) },
  thumbnail: {
    lire(v: unknown) {
      const { title, part, moment, refs, episode, style, badge, overlay, idee, neuve } = controler<Thumbnail>(
        v,
        validThumbnail(v as Thumbnail),
      );
      return { title, part, moment, refs, episode, style, badge, overlay, idee, neuve };
    },
  },
  miniature: { lire: (v: unknown) => controler<number>(v, Number.isInteger(v) && Number(v) >= 1 && Number(v) <= PROPOSITIONS_MAX) },
  affiche: { lire: (v: unknown) => controler<string>(v, typeof v === 'string' && !!v.trim() && v.length <= 300) },
  brouillonEnAttente: { exclu: 'Un nouvel import ne reprend aucune demande en cours.' },
  magi: {
    lire: (v: unknown) =>
      Object.fromEntries(
        Object.entries(controler<Record<string, PromptMagi>>(v, promptsValides(v))).map(([n, { texte, source, modifie }]) => [
          n,
          { texte, source, ...(modifie === true && { modifie }) },
        ]),
      ),
  },
  publication: {
    lire(v: unknown) {
      const { description, hashtags, modifie } = controler<Publication>(v, publicationValide(v));
      return { description, hashtags, ...(modifie === true && { modifie }) };
    },
  },
  publie: { lire: (v: unknown) => controler<number>(v, Number.isSafeInteger(v) && (v as number) > 0) },
  avis: { exclu: 'Les images restaurées se valident et se relisent de nouveau.' },
  timings: {
    fichier: 'timing',
    lire: (v, cle) =>
      controler<Timing[]>(v, /^video:\d+$/.test(takeSource(cle) ?? cle) && Array.isArray(v) && fits(v as Timing[], v.length, Infinity)).map(
        ({ start, end }) => ({ start, end }),
      ),
  },
  moteurs: { fichier: 'moteur', lire: (v, cle) => controler<MoteursVideo[string]>(v, moteurValide(cle, v)) },
  takes: { exclu: 'Retrouvées par le nom de chaque fichier.' },
  clipSeconds: { exclu: 'Mesurées de nouveau sur les vidéos restaurées.' },
  stale: { exclu: 'Un fichier périmé n’est pas sauvegardé.' },
  jobs: { exclu: 'Demandes et erreurs de cet ordinateur. Seule l’heure de réception part, avec chaque fichier (`dates`).' },
  imagesApproved: { exclu: 'Les images restaurées se valident de nouveau avant une génération.' },
  mixAt: { exclu: 'Un film restauré ne devient pas le modèle de style des suivants.' },
  copyMissing: { exclu: 'Dossier de sortie de cet ordinateur.' },
  exported: { exclu: 'Dossier de sortie de cet ordinateur.' },
  exportFolder: { exclu: 'Dossier de sortie de cet ordinateur.' },
  script: { exclu: 'Dossier de sortie de cet ordinateur.' },
} satisfies Regles<PkgState>;

const REGLES_FILM = {
  musiqueRadar: { lire: (v: unknown) => controler<string>(v, typeof v === 'string' && v.length <= 300) },
  html: { exclu: 'Écrit à part dans le manifeste.' },
  title: { exclu: 'Relu dans le scénario.' },
  scenes: { exclu: 'Relues dans le scénario.' },
  id: { exclu: 'Chaque restauration crée un film indépendant.' },
  added: { exclu: 'Date de la restauration.' },
  origin: { exclu: 'Le film vient alors de la sauvegarde.' },
  draftId: { exclu: 'Le brouillon reste sur cet ordinateur.' },
} satisfies Regles<StoredPkg>;

type Gardes<T, R> = { [K in keyof T & keyof R as R[K] extends { exclu: string } ? never : K]?: T[K] };
export type EtatGarde = Gardes<PkgState, typeof REGLES_ETAT>;
export type FilmGarde = Gardes<StoredPkg, typeof REGLES_FILM>;
type Donnees = EtatGarde & FilmGarde;
export type FilmFiles = Map<string, Blob> &
  Donnees & {
    /** Heure de réception de chaque fichier. Les prompts Higgsfield s'y réfèrent pour savoir si une image a changé. */
    dates?: Record<string, number>;
  };

type Libre = { exclu?: string; fichier?: string; lire?: (valeur: unknown, cle: string) => unknown };
const regles: Record<string, Libre> = { ...REGLES_ETAT, ...REGLES_FILM };
const duFilm = Object.entries(regles).flatMap(([nom, { fichier, lire }]) => (lire && !fichier ? [{ nom, lire }] : []));
const parFichier = Object.entries(regles).flatMap(([nom, { fichier, lire }]) => (lire && fichier ? [{ nom, fichier, lire }] : []));

const garder = (table: Record<string, Libre>, source: object) =>
  Object.fromEntries(Object.entries(source).filter(([nom, v]) => v !== undefined && table[nom]?.lire));
/** Données de l’état d’un film, puis de sa fiche, qui suivent une sauvegarde `.studio`. */
export const etatGarde = (source: object): EtatGarde => garder(REGLES_ETAT, source);
export const filmGarde = (source: object): FilmGarde => garder(REGLES_FILM, source);

// Préfixe de quatre octets (taille du manifeste UTF-8), puis les médias dans l’ordre.
// Pas de base64 : les vidéos restent des tranches de Blob.
export interface FilmCopy {
  html: string;
  files: FilmFiles;
}

export function packFilm({ html, files }: FilmCopy) {
  if (files.size > 1000) throw new Error('Trop de fichiers. Supprime des prises ou clique sur « Tout sauvegarder » dans Réglages.');
  const valeurs = files as unknown as Record<string, Record<string, unknown> | undefined>;
  const header = new TextEncoder().encode(
    JSON.stringify({
      version: 1,
      ...Object.fromEntries(duFilm.map(({ nom }) => [nom, valeurs[nom]])),
      html,
      items: Array.from(files, ([key, blob]) => ({
        key,
        type: blob.type,
        size: blob.size,
        ...Object.fromEntries(parFichier.map(({ nom, fichier }) => [fichier, valeurs[nom]?.[key]])),
        at: files.dates?.[key],
      })),
    }),
  );
  if (header.length > 16 * 1024 * 1024) throw new Error('Scénario trop volumineux pour la sauvegarde.');
  const size = new DataView(new ArrayBuffer(4));
  size.setUint32(0, header.length);
  return new Blob([size, header, ...files.values()], { type: 'application/octet-stream' });
}

export async function unpackFilm(file: Blob): Promise<FilmCopy> {
  const invalid = invalide();
  if (file.size < 4) throw invalid;
  const length = new DataView(await file.slice(0, 4).arrayBuffer()).getUint32(0);
  let offset = 4 + length;
  if (length > 16 * 1024 * 1024 || offset > file.size) throw invalid;
  type Item = { key: string; type: string; size: number; at?: number } & Record<string, unknown>;
  let data: { version: number; html: string; items: Item[] } & Record<string, unknown>;
  try {
    data = JSON.parse(await file.slice(4, offset).text());
  } catch {
    throw invalid;
  }
  if (data?.version !== 1 || typeof data.html !== 'string' || !Array.isArray(data.items) || data.items.length > 1000) throw invalid;
  const files: FilmFiles = new Map<string, Blob>();
  const lus: Record<string, unknown> = {};
  for (const { nom, lire } of duFilm) if (data[nom] !== undefined) lus[nom] = lire(data[nom], '');
  for (const item of data.items) {
    if (
      !item ||
      typeof item.key !== 'string' ||
      files.has(item.key) ||
      typeof item.type !== 'string' ||
      !Number.isSafeInteger(item.size) ||
      item.size <= 0 ||
      item.size > file.size - offset
    )
      throw invalid;
    for (const { nom, fichier, lire } of parFichier) {
      if (item[fichier] === undefined) continue;
      lus[nom] = { ...(lus[nom] as object), [item.key]: lire(item[fichier], item.key) };
    }
    if (item.at !== undefined) {
      if (!Number.isSafeInteger(item.at) || item.at <= 0) throw invalid;
      files.dates ??= {};
      files.dates[item.key] = item.at;
    }
    // Avant décembre 2026, un film pouvait contenir une musique. Elle s’ajoute maintenant dans TikTok.
    if (item.key !== 'music') files.set(item.key, file.slice(offset, offset + item.size, item.type));
    offset += item.size;
  }
  if (offset !== file.size) throw invalid;
  return { html: data.html, files: Object.assign(files, lus) };
}
