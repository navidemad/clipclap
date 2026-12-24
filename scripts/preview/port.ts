const PREMIER = 4173;
const ESSAIS = 50;

/** Ouvre l'aperçu sur le premier port libre à partir de 4173. Un PORT demandé reste strict :
    glisser vers un autre laisserait capturer l'aperçu d'un autre worktree en croyant voir le sien. */
export function surPortLibre<T>(ouvrir: (port: number) => T, demande?: string): T {
  if (demande) return ouvrir(Number(demande));
  for (let port = PREMIER; port < PREMIER + ESSAIS; port++) {
    try {
      return ouvrir(port);
    } catch (error) {
      if ((error as { code?: string }).code !== 'EADDRINUSE') throw error;
    }
  }
  throw new Error(`Aucun port libre entre ${PREMIER} et ${PREMIER + ESSAIS - 1}. Arrête un aperçu ou choisis PORT.`);
}
