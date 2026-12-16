import { norm } from './parse';

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
export const pad = (n: number) => String(n).padStart(2, '0');
export const slug = (s: string) => norm(s).toLowerCase().replace(/ /g, '-').slice(0, 60) || 'x';
/** Nom de fichier ou de dossier valable sur Windows comme sur macOS */
export const safe = (s: string) =>
  String(s || 'package')
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
export const toData = (b: Blob) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result as string);
    r.onerror = rej;
    r.readAsDataURL(b);
  });
export const errText = (e: unknown) => String((e as Error)?.message || e);
