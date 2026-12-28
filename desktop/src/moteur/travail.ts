// Dossiers de travail des rendus : créés, comptés et retirés ici, pour que le motif supprimé reste celui que l'app crée.
import { lstatSync, readdirSync } from 'node:fs';
import { mkdtemp, rm, statfs } from 'node:fs/promises';
import { join } from 'node:path';

const PREFIXE = 'rendu-';
/** Six caractères ajoutés par mkdtemp, lettres et chiffres sous Mac comme sous Windows. */
const ABANDON = new RegExp(`^${PREFIXE}[A-Za-z0-9]{6}$`);

export const creerTravail = (dossier: string) => mkdtemp(join(dossier, PREFIXE));

/**
 * Retire les dossiers laissés par un arrêt brutal pendant un rendu. À appeler une seule fois, au démarrage de l'app et
 * avant tout rendu : la liste est relevée sur-le-champ, un dossier créé ensuite n'y figure donc jamais.
 * Le verrou d'instance de l'app garantit qu'aucune autre fenêtre ne rend un film dans ce dossier de données.
 */
export function retirerAbandons(dossier: string) {
  let abandons: string[] = [];
  try {
    // lstat : un lien vers un dossier n'est pas un dossier de travail, quel que soit son nom.
    abandons = readdirSync(dossier).filter((nom) => ABANDON.test(nom) && lstatSync(join(dossier, nom)).isDirectory());
  } catch {
    /* Dossier illisible : le prochain démarrage réessaiera. */
  }
  // Sous Windows, un FFmpeg encore vivant peut retenir un fichier. L'app démarre quand même.
  return Promise.allSettled(abandons.map((nom) => rm(join(dossier, nom), { recursive: true, force: true, maxRetries: 3 })));
}

/**
 * Place prise par un rendu, en octets. Les vidéos y passent quatre fois : scènes préparées, film assemblé, film avec
 * sous-titres, copie livrée. Mesuré le 28 décembre 2026 : une prise 720p double en étant agrandie en 1080p, et une scène
 * préparée pèse 0,6 à 0,9 Mo par seconde. Compter le triple garde une marge pour une source très compressée. Le plafond
 * de 2 Mo évite qu'une source en 4K fasse refuser un film qui tiendrait. S'y ajoute le son des scènes : 48 kHz, stéréo, 16 bits.
 */
export function placeRendu(clips: { taille: number; duree: number }[]) {
  let octets = 0;
  for (const { taille, duree } of clips) octets += 4 * Math.min(3 * taille, 2_000_000 * duree) + 192_000 * duree;
  return octets;
}

export async function verifierPlace(dossier: string, octets: number) {
  const { bavail, bsize } = await statfs(dossier);
  const manque = octets - bavail * bsize;
  if (manque > 0) throw new Error(`Espace disque insuffisant. Libère au moins ${Math.ceil(manque / 1e7) * 10} Mo.`);
}
