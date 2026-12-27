import { norm } from './parse';

export { safe } from './nomFichier';

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
export const pad = (n: number) => String(n).padStart(2, '0');
export const slug = (s: string) => norm(s).toLowerCase().replace(/ /g, '-').slice(0, 60) || 'x';
export const toData = (b: Blob) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result as string);
    r.onerror = rej;
    r.readAsDataURL(b);
  });
export const errText = (e: unknown) => String((e as Error)?.message || e);
