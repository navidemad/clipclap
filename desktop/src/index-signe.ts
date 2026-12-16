// Index signé d'un canal de mise à jour : la coquille (version à trois nombres) ou les outils IA (empreinte).
// La signature ed25519 porte sur les octets exacts de `corps` : pas de forme canonique à recalculer.
// Chaque fichier y figure avec sa taille et son empreinte SHA-256, vérifiées après téléchargement.
import { createPublicKey, type KeyObject, sign, verify } from 'node:crypto';

export interface Fichier {
  nom: string;
  taille: number;
  sha256: string;
}
export interface Corps {
  format: 1;
  canal: string;
  version: string;
  publie: string;
  fichiers: Record<string, Fichier>;
}
interface Enveloppe {
  cle: string;
  signature: string;
  corps: string;
}

const MAX_FICHIER = 2 * 1024 * 1024 * 1024;
const SPKI_ED25519 = Buffer.from('302a300506032b6570032100', 'hex');

export function clePublique(brute: string): KeyObject {
  const octets = Buffer.from(brute, 'base64');
  if (octets.length !== 32) throw new Error('Clé publique invalide');
  return createPublicKey({ key: Buffer.concat([SPKI_ED25519, octets]), format: 'der', type: 'spki' });
}

function version(v: unknown): number[] {
  if (typeof v !== 'string' || !/^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/.test(v)) throw new Error('Version invalide');
  return v.split('.').map(Number);
}

/** Vrai si `a` est strictement plus récente que `b` (versions à trois nombres). */
export function plusRecente(a: string, b: string) {
  const x = version(a);
  const y = version(b);
  return (x[0] - y[0] || x[1] - y[1] || x[2] - y[2]) > 0;
}

/** Clé de `fichiers` pour cette machine : darwin-arm64, darwin-x64 ou win32-x64. */
export const cible = (plateforme: string, arch: string) => `${plateforme}-${arch}`;

export function signerIndex(corps: Corps, clePrivee: KeyObject | string, idCle: string): string {
  const texte = JSON.stringify(corps);
  verifierCorps(JSON.parse(texte), corps.canal);
  const signature = sign(null, Buffer.from(texte, 'utf8'), clePrivee).toString('base64');
  return `${JSON.stringify({ cle: idCle, signature, corps: texte } satisfies Enveloppe, null, 2)}\n`;
}

/**
 * Rend le corps d'un index seulement s'il est signé par une clé de confiance et décrit le bon canal.
 * Toute anomalie lève une erreur : l'app garde alors sa version actuelle.
 */
export function verifierIndex(texte: string, cles: Record<string, string>, canal: string): Corps {
  if (typeof texte !== 'string' || texte.length > 1024 * 1024) throw new Error('Index invalide');
  const enveloppe = JSON.parse(texte) as Partial<Enveloppe>;
  if (!enveloppe || typeof enveloppe.corps !== 'string' || typeof enveloppe.signature !== 'string' || typeof enveloppe.cle !== 'string')
    throw new Error('Index invalide');
  const publique = Object.hasOwn(cles, enveloppe.cle) ? cles[enveloppe.cle] : undefined;
  if (!publique) throw new Error('Clé de signature inconnue');
  if (!verify(null, Buffer.from(enveloppe.corps, 'utf8'), clePublique(publique), Buffer.from(enveloppe.signature, 'base64')))
    throw new Error('Signature invalide');
  return verifierCorps(JSON.parse(enveloppe.corps), canal);
}

function verifierCorps(corps: Partial<Corps>, canal: string): Corps {
  if (corps?.format !== 1 || corps.canal !== canal) throw new Error('Canal inattendu');
  // Les outils n'ont pas de numéro : leur empreinte (bun.lock et recette) les identifie.
  if (canal === 'outils') {
    if (typeof corps.version !== 'string' || !/^[0-9a-f]{16}$/.test(corps.version)) throw new Error('Version invalide');
  } else version(corps.version);
  if (typeof corps.publie !== 'string' || Number.isNaN(Date.parse(corps.publie))) throw new Error('Date invalide');
  if (!corps.fichiers || typeof corps.fichiers !== 'object' || Array.isArray(corps.fichiers)) throw new Error('Fichiers invalides');
  for (const [cle, f] of Object.entries(corps.fichiers)) {
    if (!/^[a-z0-9]+-[a-z0-9]+$/.test(cle)) throw new Error('Plateforme invalide');
    // Un nom simple : il sert de nom de fichier local et de fin d'URL.
    if (!f || typeof f.nom !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,150}$/.test(f.nom) || f.nom.includes('..'))
      throw new Error('Nom de fichier invalide');
    if (!Number.isSafeInteger(f.taille) || f.taille <= 0 || f.taille > MAX_FICHIER) throw new Error('Taille invalide');
    if (typeof f.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(f.sha256)) throw new Error('Empreinte invalide');
  }
  return corps as Corps;
}
