import { cause } from './electron';
/** Taille des blocs envoyés à la coquille : une sauvegarde de plusieurs Go ne passe jamais en un seul message. */
export const BLOC = 8 * 1024 * 1024;

export async function enregistrer(
  blob: Blob,
  chemin: string,
  conflit: 'overwrite' | 'uniquify',
  dossier?: string,
  pont = window.studio,
  transfer?: { signal: AbortSignal; finalize: () => void },
) {
  transfer?.signal.throwIfAborted();
  let id: string;
  try {
    id = await pont.telechargements.ouvrir({ chemin, conflit, taille: blob.size, dossier });
  } catch (e) {
    throw cause(e);
  }
  try {
    for (let debut = 0; debut < blob.size; debut += BLOC) {
      transfer?.signal.throwIfAborted();
      const bytes = new Uint8Array(await blob.slice(debut, debut + BLOC).arrayBuffer());
      transfer?.signal.throwIfAborted();
      await pont.telechargements.bloc(id, bytes);
    }
    transfer?.signal.throwIfAborted();
    transfer?.finalize();
    // La coquille ne répond qu'une fois le fichier complet, synchronisé et à sa place.
    const recu = await pont.telechargements.terminer(id);
    if (recu.taille !== blob.size || (conflit === 'overwrite' && recu.nom.normalize() !== chemin.split('/').pop()?.normalize())) {
      throw new Error(`Vérifie le fichier ${chemin.split('/').pop()} dans le dossier du film.`);
    }
    return recu;
  } catch (e) {
    await pont.telechargements.annuler(id).catch(() => {});
    transfer?.signal.throwIfAborted();
    throw cause(e);
  }
}
