import { type Bilan, lireBilan } from './bilan';
import { type PromptMagi, promptsValides } from './magi';
import { checkedMix, type Mix } from './mix';
import { type MoteursVideo, moteurValide } from './tabs';
import { takeSource } from './takes';
import { type Thumbnail, validThumbnail } from './thumbnail';
import { fits, type Timing } from './timing';
export type FilmFiles = Map<string, Blob> & {
  bilan?: Bilan;
  mix?: Mix;
  timings?: Record<string, Timing[]>;
  thumbnail?: Thumbnail;
  magi?: Record<string, PromptMagi>;
  moteurs?: MoteursVideo;
  /** Heure de réception de chaque fichier. Les prompts Higgsfield s'y réfèrent pour savoir si une image a changé. */
  dates?: Record<string, number>;
};
// Préfixe de quatre octets (taille du manifeste UTF-8), puis les médias dans l’ordre.
// Pas de base64 : les vidéos restent des tranches de Blob.
export interface FilmCopy {
  html: string;
  files: FilmFiles;
}

export function packFilm({ html, files }: FilmCopy) {
  if (files.size > 1000) throw new Error('Trop de fichiers. Supprime des prises ou clique sur « Tout sauvegarder » dans Réglages.');
  const header = new TextEncoder().encode(
    JSON.stringify({
      version: 1,
      thumbnail: files.thumbnail,
      bilan: files.bilan,
      mix: files.mix,
      magi: files.magi,
      html,
      items: Array.from(files, ([key, blob]) => ({
        key,
        type: blob.type,
        size: blob.size,
        timing: files.timings?.[key],
        moteur: files.moteurs?.[key],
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
  const invalid = new Error('Sauvegarde illisible ou incomplète. Choisis un autre fichier .studio.');
  if (file.size < 4) throw invalid;
  const length = new DataView(await file.slice(0, 4).arrayBuffer()).getUint32(0);
  let offset = 4 + length;
  if (length > 16 * 1024 * 1024 || offset > file.size) throw invalid;
  let data: {
    version: number;
    bilan?: Bilan;
    mix?: Mix;
    thumbnail?: Thumbnail;
    magi?: Record<string, PromptMagi>;
    html: string;
    items: { key: string; type: string; size: number; timing?: Timing[]; moteur?: unknown; at?: number }[];
  };
  try {
    data = JSON.parse(await file.slice(4, offset).text());
  } catch {
    throw invalid;
  }
  if (data?.version !== 1 || typeof data.html !== 'string' || !Array.isArray(data.items) || data.items.length > 1000) throw invalid;
  const files: FilmFiles = new Map<string, Blob>();
  if (data.bilan !== undefined) files.bilan = lireBilan(data.bilan);
  if (data.mix) files.mix = checkedMix(data.mix);
  if (data.magi !== undefined) {
    if (!promptsValides(data.magi)) throw invalid;
    files.magi = Object.fromEntries(
      Object.entries(data.magi).map(([n, { texte, source, modifie }]) => [n, { texte, source, ...(modifie === true && { modifie }) }]),
    );
  }
  if (data.thumbnail !== undefined) {
    if (!validThumbnail(data.thumbnail)) throw invalid;
    const { title, part, moment, refs, episode, style, badge, overlay } = data.thumbnail;
    files.thumbnail = { title, part, moment, refs, episode, style, badge, overlay };
  }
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
    if (item.timing !== undefined) {
      if (
        !/^video:\d+$/.test(takeSource(item.key) ?? item.key) ||
        !Array.isArray(item.timing) ||
        !fits(item.timing, item.timing.length, Infinity)
      )
        throw invalid;
      files.timings ??= {};
      files.timings[item.key] = item.timing.map(({ start, end }) => ({ start, end }));
    }
    if (item.moteur !== undefined) {
      if (!moteurValide(item.key, item.moteur)) throw invalid;
      files.moteurs ??= {};
      files.moteurs[item.key] = item.moteur;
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
  return { html: data.html, files };
}
