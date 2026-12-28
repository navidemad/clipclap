// Règles de chemins de la coquille, sans dépendance à Electron : testées par Vitest.
import { isAbsolute, relative, resolve, sep } from 'node:path';

const controle = (texte: string) => [...texte].some((c) => (c.codePointAt(0) ?? 0) < 32 || c.codePointAt(0) === 127);
const RESERVES = /^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])(\..*)?$/i;

/**
 * Découpe un chemin relatif venu de la page (« Studio/Mon film/01.png »).
 * Refuse tout ce qui pourrait sortir du dossier visé ou viser un fichier spécial, sous Mac comme sous Windows :
 * absolu, `..`, antislash, deux-points (lecteur ou flux alternatif), caractères de contrôle, noms réservés.
 */
export function segments(chemin: unknown): string[] {
  if (typeof chemin !== 'string' || !chemin || chemin.length > 1024) throw new Error('Chemin invalide');
  if (chemin.startsWith('/') || isAbsolute(chemin)) throw new Error('Chemin absolu refusé');
  const parts = chemin.normalize('NFC').split('/');
  for (const part of parts) {
    if (!part || part === '.' || part === '..') throw new Error('Chemin invalide');
    if (part.length > 200 || /[\\:*?"<>|]/.test(part) || controle(part)) throw new Error('Nom de fichier invalide');
    if (/[. ]$/.test(part) || RESERVES.test(part)) throw new Error('Nom de fichier invalide');
  }
  return parts;
}

/**
 * Vrai pour une adresse du studio (studio://app/…). L'origine d'un protocole maison vaut « null » pour l'URL de Node :
 * on compare donc le protocole et l'hôte, sans identifiants ni port.
 */
export function estStudio(adresse: unknown) {
  if (typeof adresse !== 'string') return false;
  try {
    const url = new URL(adresse);
    return url.protocol === 'studio:' && url.host === 'app' && !url.username && !url.password && !url.port;
  } catch {
    return false;
  }
}

/** Vrai si `cible` est `racine` ou se trouve dessous (chemins déjà résolus). */
export function dans(racine: string, cible: string) {
  const r = relative(resolve(racine), resolve(cible));
  return r === '' || (!r.startsWith('..') && !isAbsolute(r) && !r.startsWith(sep));
}

/** Fichier servi pour une URL `studio://app/…`, ou `null` si elle sort du contenu. */
export function fichierServi(racine: string, pathname: string): string | null {
  let chemin: string;
  try {
    chemin = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (chemin.includes('\0') || chemin.includes('\\')) return null;
  const cible = resolve(racine, `.${chemin.startsWith('/') ? chemin : `/${chemin}`}`);
  return dans(racine, cible) && cible !== resolve(racine) ? cible : null;
}

const TYPES: Record<string, string> = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  mjs: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  json: 'application/json; charset=utf-8',
  txt: 'text/plain; charset=utf-8',
  svg: 'image/svg+xml',
  png: 'image/png',
  jpg: 'image/jpeg',
  webp: 'image/webp',
  woff2: 'font/woff2',
  woff: 'font/woff',
  ttf: 'font/ttf',
  // WebAssembly.instantiateStreaming exige ce type exact (Whisper).
  wasm: 'application/wasm',
  map: 'application/json; charset=utf-8',
};
export const typeMime = (fichier: string) => TYPES[fichier.split('.').pop()?.toLowerCase() ?? ''] ?? 'application/octet-stream';

// Même périmètre que l'extension : la page ne contacte que Hugging Face (poids de Whisper).
// Les médias reçus de la liaison locale arrivent en data: ou blob:.
export const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "worker-src 'self' blob:",
  "connect-src 'self' data: blob: https://huggingface.co https://*.huggingface.co https://*.hf.co",
  "img-src 'self' data: blob:",
  "media-src 'self' data: blob:",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');

/**
 * Port du serveur Vite de `bun run app:dev`, ou rien. L'app empaquetée ne le lit jamais. L'hôte ne se règle pas :
 * la coquille ne relaie que 127.0.0.1, sinon une page venue d'ailleurs recevrait le pont.
 */
export function portVite(empaquetee: boolean, valeur: string | undefined) {
  if (empaquetee || !valeur || !/^[1-9]\d{0,4}$/.test(valeur)) return;
  const port = Number(valeur);
  return port < 65536 ? port : undefined;
}

/** Adresse Vite d'un fichier demandé sous `studio://app`. Le chemin ne peut changer ni l'hôte ni le port. */
export function adresseVite(port: number, chemin: string, recherche: string) {
  const url = new URL(`http://127.0.0.1:${port}`);
  url.pathname = chemin;
  url.search = recherche;
  return url.href;
}

/**
 * Politique d'une page servie par Vite. Seuls le studio et le Kit écoutent les retouches : l'atelier et la transcription
 * gardent la politique livrée, donc une retouche ne recharge jamais une production déjà payée.
 */
export const cspVite = (port: number, chemin: string) =>
  chemin === '/studio.html' || chemin === '/kit.html' ? CSP.replace('connect-src', `connect-src ws://127.0.0.1:${port}`) : CSP;
