/* Noms écrits sur le disque, partagés avec la coquille : elle retrouve le dossier d'un film sans recevoir de chemin. */

/** Nom de fichier ou de dossier valable sur Windows comme sur macOS */
export const safe = (s: string) =>
  String(s || 'package')
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);

/** Dossier d'un film. Un import récent porte son identifiant : deux films de même titre ne se mélangent pas. */
export const dossierDuFilm = (id: string, titre: string) => (id.startsWith('f-') ? `${safe(titre)} - ${id.slice(2, 14)}` : safe(titre));
