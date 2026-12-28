import { lireBilan } from './bilan';
import type { StudioRow } from './db';
import { decoupage } from './decoupage';
import { promptsValides } from './magi';
import { checkedMix } from './mix';
import { BLOC } from './platform/fichiers';
import type { Media } from './platform/projets';
import { publicationValide } from './publication';
import { regieValide } from './regie';
import { avisValides } from './relecture';
import { bibleValide, nouveauxValides } from './serie';
import { moteurValide } from './tabs';
import { validCover, validThumbnail } from './thumbnail';
import { visuelsValides } from './visuelsSerie';

export const preferences = ['settings', 'cal_gpt', 'cal_grok', 'cal_claude', 'musiques'];
export const pendingSettings = '__restoreSettings';
export interface StudioCopy {
  rows: StudioRow[];
  local: Record<string, unknown>;
  folder?: string;
}
const format = 'clipclap/1';
// Même contenu, écrit avant le changement de nom : ces sauvegardes se restaurent toujours.
const formats = [format, 'studio-local/1'];
/** Extension d'une sauvegarde complète. `.studio-local` vient d'avant ClipClap et s'ouvre toujours. */
export const BACKUP_EXT = '.clipclap';
export const BACKUP_ACCEPT = '.clipclap,.studio-local';
export const isBackup = (name: string) => /\.(?:clipclap|studio-local)$/i.test(name);
const invalid = 'Sauvegarde incomplète ou illisible. Rien n’a été modifié.';
type Progress = (percent: number) => void;

// Empreinte de la suite ordonnée des empreintes de blocs. Même un gros MP4
// ne demande que 8 Mio à la fois, sans conversion en texte.
export async function digest(blob: Blob, progress?: Progress, signal?: AbortSignal) {
  const block = BLOC;
  const hashes = new Uint8Array(32 * Math.ceil(blob.size / block));
  for (let i = 0; i < blob.size; i += block) {
    signal?.throwIfAborted();
    const bytes = await blob.slice(i, i + block).arrayBuffer();
    hashes.set(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (32 * i) / block);
    progress?.(Math.round((100 * (i + bytes.byteLength)) / blob.size));
  }
  signal?.throwIfAborted();
  const result = await crypto.subtle.digest('SHA-256', hashes);
  signal?.throwIfAborted();
  return new Uint8Array(result);
}

export function preparerArchive(copy: StudioCopy, bureau: boolean) {
  const parts: (Blob | Media)[] = [];
  const index = copy.rows.map(([store, key, value]) => {
    const data = store === 'media' ? value : new Blob([JSON.stringify(value)]);
    if (bureau && store === 'media') {
      const m = data as Media;
      if (!m || !/^[a-f0-9]{64}$/.test(m.id) || !Number.isSafeInteger(m.taille) || m.taille < 0) throw new Error(invalid);
      parts.push(m);
      const file = m.nom === undefined ? undefined : { name: m.nom, lastModified: m.modifie };
      return { store, key, size: m.taille, type: m.type, file };
    }
    if (!(data instanceof Blob)) throw new Error('Média illisible. Vérifie les fichiers de ClipClap.');
    parts.push(data);
    const file = data instanceof File ? { name: data.name, lastModified: data.lastModified } : undefined;
    return { store, key, size: data.size, type: data.type, file };
  });
  const header = new Blob([JSON.stringify({ format, local: copy.local, folder: copy.folder, index })]);
  if (header.size > 16 * 1024 * 1024) throw new Error('Liste des fichiers trop volumineuse. Garde ton ancienne installation.');
  const length = new DataView(new ArrayBuffer(4));
  length.setUint32(0, header.size);
  return { parts: [new Blob([length, header]), ...parts], taille: 36 + header.size + index.reduce((n, x) => n + x.size, 0) };
}

export async function packStudio(copy: StudioCopy, progress?: Progress, signal?: AbortSignal) {
  const { parts } = preparerArchive(copy, false);
  const payload = new Blob(parts as Blob[]);
  return new Blob([await digest(payload, progress, signal), payload], { type: 'application/octet-stream' });
}

function parse(text: string) {
  return JSON.parse(text, (key, value) => {
    if (['__proto__', 'constructor', 'prototype'].includes(key)) throw new Error(invalid);
    return value;
  });
}

// Un fichier importé ne doit pas introduire de liens arbitraires ni de références
// à un téléchargement ou à un onglet appartenant à une autre installation.
function portable(store: string, key: string, value: ReturnType<typeof parse>) {
  if (store === 'pkgs') {
    if (
      value?.id !== key ||
      (value.musiqueRadar !== undefined && typeof value.musiqueRadar !== 'string') ||
      typeof value.html !== 'string' ||
      typeof value.title !== 'string' ||
      (value.scenes && !Array.isArray(value.scenes))
    )
      throw new Error(invalid);
  } else if (store === 'state') {
    if (key === '__outDir' || key === pendingSettings) throw new Error(invalid);
    if (key.startsWith('__name:')) {
      if (typeof value !== 'string') throw new Error(invalid);
      return value;
    }
    if (key === '__covers') {
      if (
        !Array.isArray(value) ||
        value.length > 20 ||
        !value.every(validCover) ||
        new Set(value.map((c) => c.title)).size !== value.length
      )
        throw new Error(invalid);
      return value;
    }
    if (key === '__activity') {
      if (!Array.isArray(value) || value.some((entry) => typeof entry?.text !== 'string')) throw new Error(invalid);
      return value;
    }
    if (key === '__draft' && !value) return value;
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(invalid);
    if (key.startsWith('draft:') || key === '__draft') {
      if (
        (key !== '__draft' && (typeof value.id !== 'string' || `draft:${value.id}` !== key)) ||
        ['desc', 'url', 'author', 'transcript', 'idea'].some((k) => value[k] != null && typeof value[k] !== 'string') ||
        (value.pistesRadar !== undefined &&
          (!Array.isArray(value.pistesRadar?.actions) ||
            value.pistesRadar.actions.length > 3 ||
            new Set(value.pistesRadar.actions).size !== value.pistesRadar.actions.length ||
            value.pistesRadar.actions.some((x: unknown) => typeof x !== 'string' || x.length > 240) ||
            (value.pistesRadar.musique !== undefined && typeof value.pistesRadar.musique !== 'string'))) ||
        (value.cible !== undefined && decoupage(value.cible)?.total !== value.cible) ||
        (value.longues !== undefined && value.longues !== true) ||
        (value.sansRetours !== undefined && value.sansRetours !== true) ||
        (value.visuels !== undefined && !visuelsValides(value.visuels)) ||
        (value.nouveaux !== undefined && !nouveauxValides(value.nouveaux)) ||
        (value.regie !== undefined && !regieValide(value.regie)) ||
        (value.bible !== undefined && !bibleValide(value.bible)) ||
        (value.chatUrl && !/^https:\/\/claude\.ai\//.test(value.chatUrl)) ||
        value.frames?.some((frame: { data: string }) => !/^data:image\/(jpeg|png|webp);base64,/.test(frame.data))
      )
        throw new Error(invalid);
    } else {
      if (
        (value.gptUrl && !/^https:\/\/chatgpt\.com\//.test(value.gptUrl)) ||
        (value.botUrl && !/^https:\/\/grok\.com\//.test(value.botUrl))
      )
        throw new Error(invalid);
      if (value.thumbnail?.overlay !== undefined && !validThumbnail(value.thumbnail)) throw new Error(invalid);
      if (value.bilan !== undefined) value.bilan = lireBilan(value.bilan);
      if (value.magi !== undefined && !promptsValides(value.magi)) throw new Error(invalid);
      if (value.avis !== undefined && !avisValides(value.avis)) throw new Error(invalid);
      if (value.publication !== undefined && !publicationValide(value.publication)) throw new Error(invalid);
      if (
        value.moteurs !== undefined &&
        (!value.moteurs ||
          typeof value.moteurs !== 'object' ||
          Array.isArray(value.moteurs) ||
          !Object.entries(value.moteurs).every(([cle, moteur]) => moteurValide(cle, moteur)))
      )
        throw new Error(invalid);
      if (value.mix !== undefined) value.mix = checkedMix(value.mix);
      delete value.script;
      for (const id of Object.keys(value.jobs ?? {})) {
        const job = value.jobs[id];
        if (!job || typeof job !== 'object') throw new Error(invalid);
        delete job.request;
      }
    }
  } else throw new Error(invalid);
  return value;
}

export async function unpackStudio(file: Blob, progress?: Progress, signal?: AbortSignal): Promise<StudioCopy> {
  const prefix = await file.slice(0, 36).arrayBuffer();
  if (prefix.byteLength !== 36) throw new Error(invalid);
  const length = new DataView(prefix).getUint32(32);
  let offset = 36 + length;
  if (length > 16 * 1024 * 1024 || offset > file.size) throw new Error(invalid);
  const actual = await digest(file.slice(32), progress, signal);
  if (actual.some((byte, i) => byte !== new Uint8Array(prefix)[i])) throw new Error(invalid);
  const header = parse(await file.slice(36, offset).text());
  if (!formats.includes(header.format)) throw new Error('Format inconnu. Mets à jour ClipClap et choisis une sauvegarde complète.');
  const { local, folder, index } = header;
  if (
    !Array.isArray(index) ||
    !local ||
    typeof local !== 'object' ||
    Array.isArray(local) ||
    Object.entries(local).some(([k, v]) => !preferences.includes(k) || !v || typeof v !== 'object' || Array.isArray(v)) ||
    ['folder', 'botRules', 'botTemplate', 'attach'].some(
      (k) => local.settings?.[k] !== undefined && typeof local.settings[k] !== 'string',
    ) ||
    (folder !== undefined && typeof folder !== 'string')
  )
    throw new Error(invalid);
  const rows: StudioRow[] = [];
  const seen = new Set<string>();
  for (const { store, key, size, type, file: meta } of index) {
    signal?.throwIfAborted();
    const id = `${store}:${key}`;
    if (
      typeof key !== 'string' ||
      !key ||
      seen.has(id) ||
      !Number.isSafeInteger(size) ||
      size < 0 ||
      size > file.size - offset ||
      typeof type !== 'string' ||
      (meta !== undefined && (store !== 'media' || typeof meta?.name !== 'string' || !Number.isSafeInteger(meta.lastModified)))
    )
      throw new Error(invalid);
    seen.add(id);
    const part = file.slice(offset, offset + size, type);
    const media = meta ? new File([part], meta.name, { type, lastModified: meta.lastModified }) : part;
    rows.push([store, key, store === 'media' ? media : portable(store, key, parse(await part.text()))]);
    offset += size;
  }
  signal?.throwIfAborted();
  if (offset !== file.size) throw new Error(invalid);
  return { rows, local, folder };
}
