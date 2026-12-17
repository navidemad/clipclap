import { acp } from './acp';
import { readCaptions, type SourceCue } from './captions';

export interface SonTikTok {
  titre: string;
  artiste: string;
  id: string;
}
export interface TikTokInfo {
  son?: SonTikTok;
  desc: string;
  author: string;
  duration: number;
}
export interface TikTokTrack {
  lang: string;
  text: string;
}
export interface TikTokRead {
  info: TikTokInfo;
  subs: TikTokTrack[];
  /** Version vidéo reçue et nombre de versions proposées par TikTok, pour demander la suivante. */
  video?: { index: number; total: number; blob: Blob };
}

/**
 * La liaison locale lit la page TikTok, ses sous-titres et la vidéo à partir de la version `attempt`.
 * Aucun onglet ni script de contenu : le Studio n'a plus besoin d'un accès aux sites TikTok.
 */
export async function readTikTok(url: string, attempt: number, signal?: AbortSignal): Promise<TikTokRead> {
  let head: { info?: TikTokInfo; subs?: TikTokTrack[]; video?: { index: number; total: number } } = {};
  const { data } = await acp(
    'tiktok',
    { url, essai: attempt },
    { signal, timeout: 4 * 60000, info: (message) => (head = message as typeof head) },
  );
  if (!head.info) throw new Error('Réponse incomplète de TikTok. Réessaie ou dépose le MP4.');
  const video = head.video && data ? { ...head.video, blob: await (await fetch(`data:video/mp4;base64,${data}`)).blob() } : undefined;
  return { info: head.info, subs: head.subs ?? [], video };
}

/** Description et sous-titres seulement, sans télécharger la vidéo : de quoi faire analyser une vidéo du Radar. */
export async function lireTexteTikTok(url: string, signal?: AbortSignal): Promise<Omit<TikTokRead, 'video'>> {
  let head: { info?: TikTokInfo; subs?: TikTokTrack[] } = {};
  await acp('tiktok', { url, essai: 0, texte: true }, { signal, timeout: 60000, info: (message) => (head = message as typeof head) });
  if (!head.info) throw new Error('Réponse incomplète de TikTok.');
  return { info: head.info, subs: head.subs ?? [] };
}

/** Première piste exploitable, le français d'abord. Une piste vide ne masque pas une autre langue. */
export function pickCaptions(subs: TikTokTrack[]): { lang: string; text: string; cues?: SourceCue[] } | undefined {
  const french = (lang: string) => Number(/^fr/i.test(lang));
  for (const { lang, text } of [...subs].sort((a, b) => french(b.lang) - french(a.lang))) {
    const cues = readCaptions(text);
    if (cues.length) return { lang, cues, text: cues.map((c) => c.text).join('\n') };
    // Garder le texte brut éventuel, sans prendre un écran d'erreur pour un dialogue.
    if (text.trim() && !/WEBVTT|-->|^\s*(?:<|{|\[)/.test(text)) return { lang, text: text.trim() };
  }
}
