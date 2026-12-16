import { open, realpath } from 'node:fs/promises';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import type { Media } from '../../src/lib/platform/projets.ts';

function plage(demande: string, taille: number) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(demande);
  if (!m || (!m[1] && !m[2])) return;
  const debut = m[1] ? Number(m[1]) : Math.max(0, taille - Number(m[2]));
  const fin = m[1] && m[2] ? Math.min(taille - 1, Number(m[2])) : taille - 1;
  if (debut <= fin && Number.isSafeInteger(debut) && Number.isSafeInteger(fin)) return { debut, fin };
}

// Refuser les types actifs, même pour les fichiers importés d'une sauvegarde.
export async function apercu(dossier: string, media: Media, range: string | null) {
  const { id, taille, type } = media;
  const racine = await realpath(dossier);
  if (!/^[a-f0-9]{64}$/.test(id)) throw new Error('Média inconnu');
  const fichier = join(racine, 'originaux', id);
  if ((await realpath(fichier)) !== fichier) throw new Error('Média déplacé');
  return lireVideo(fichier, taille, range, type);
}
export async function lireVideo(fichier: string, taille: number, range: string | null, type = 'video/mp4') {
  const headers = new Headers({
    'content-type': /^(image\/(png|jpeg|webp|gif)|video\/(mp4|webm|quicktime)|audio\/(wav|mpeg|mp4|ogg|webm))$/.test(type)
      ? type
      : 'application/octet-stream',
    'content-security-policy': "default-src 'none'; sandbox",
    'x-content-type-options': 'nosniff',
    'accept-ranges': 'bytes',
    'cache-control': 'no-store',
  });
  const portion = range === null ? { debut: 0, fin: taille - 1 } : plage(range, taille);
  if (!portion) return new Response(null, { status: 416, headers: { 'content-range': 'bytes */' + taille } });
  const { debut, fin } = portion;
  if (range !== null) headers.set('content-range', `bytes ${debut}-${fin}/${taille}`);
  headers.set('content-length', String(fin - debut + 1));
  const fd = await open(fichier, 'r');
  try {
    const stat = await fd.stat();
    if (!stat.isFile() || stat.size !== taille) throw new Error('Média modifié');
    if (!taille) {
      await fd.close();
      return new Response(null, { headers });
    }
    const flux = fd.createReadStream({ start: debut, end: fin });
    return new Response(Readable.toWeb(flux) as ReadableStream, { status: range === null ? 200 : 206, headers });
  } catch (e) {
    await fd.close();
    throw e;
  }
}
