import type { Pont } from './platform/contrat';
import { cause } from './platform/electron';
import { BLOC } from './platform/fichiers';
import { preparerArchive, type StudioCopy } from './studioArchive';

// Une seule lecture par original. Seules les références partagées ont besoin d'un Blob
// jusqu'à leur dernière occurrence. Les autres passent directement du flux au bloc courant.
export async function sauvegarder(
  copy: StudioCopy,
  chemin: string,
  pont: Pont['telechargements'],
  signal: AbortSignal,
  finaliser: () => void,
  progression: (p: number) => void,
) {
  signal.throwIfAborted();
  const { parts, taille } = preparerArchive(copy, true);
  const restant = new Map<string, number>();
  const partages = new Map<string, Blob>();
  for (const p of parts) if (!(p instanceof Blob)) restant.set(p.id, (restant.get(p.id) ?? 0) + 1);
  let id: string | undefined;
  try {
    const transfert = await pont.ouvrir({ chemin, conflit: 'uniquify', taille });
    id = transfert;
    signal.throwIfAborted();
    await pont.bloc(transfert, new Uint8Array(32));
    const bloc = new Uint8Array(Math.min(BLOC, taille - 32));
    const hashes = new Uint8Array(32 * Math.ceil((taille - 32) / BLOC));
    let n = 0,
      ecrit = 0;
    async function vider() {
      signal.throwIfAborted();
      const octets = bloc.subarray(0, n);
      hashes.set(new Uint8Array(await crypto.subtle.digest('SHA-256', octets)), 32 * (ecrit / BLOC));
      await pont.bloc(transfert, octets);
      ecrit += n;
      n = 0;
      progression(Math.round((100 * ecrit) / (taille - 32)));
    }
    for (const p of parts) {
      signal.throwIfAborted();
      let flux: ReadableStream<Uint8Array>;
      if (p instanceof Blob) flux = p.stream();
      else {
        const reste = (restant.get(p.id) ?? 1) - 1;
        restant.set(p.id, reste);
        let source = partages.get(p.id);
        if (!source) {
          const r = await fetch(`/media/${p.id}`, { signal });
          if (!r.ok || !r.body) throw new Error('Un média manque. Vérifie le disque.');
          if (reste) {
            source = await r.blob();
            partages.set(p.id, source);
          }
          flux = source ? source.stream() : r.body;
        } else flux = source.stream();
        if (!reste) partages.delete(p.id);
      }
      let lus = 0;
      const lecteur = flux.getReader();
      try {
        for (;;) {
          signal.throwIfAborted();
          const { done, value } = await lecteur.read();
          if (done) break;
          lus += value.length;
          for (let offset = 0; offset < value.length; ) {
            const longueur = Math.min(bloc.length - n, value.length - offset);
            bloc.set(value.subarray(offset, offset + longueur), n);
            n += longueur;
            offset += longueur;
            if (n === bloc.length) await vider();
          }
        }
      } finally {
        await lecteur.cancel().catch(() => {});
      }
      if (lus !== (p instanceof Blob ? p.size : p.taille)) throw new Error('Média incomplet. Vérifie le disque.');
    }
    if (n) await vider();
    const empreinte = new Uint8Array(await crypto.subtle.digest('SHA-256', hashes));
    signal.throwIfAborted();
    finaliser();
    const recu = await pont.terminer(transfert, empreinte);
    if (recu.taille !== taille) throw new Error('Sauvegarde incomplète. Vérifie le disque.');
    return recu;
  } catch (e) {
    if (id) await pont.annuler(id).catch(() => {});
    signal.throwIfAborted();
    throw cause(e);
  }
}
