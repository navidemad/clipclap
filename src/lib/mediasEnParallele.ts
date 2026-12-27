/** Un seul accès au film, y compris pendant une écriture asynchrone. Seule l’attente
 * du résultat après envoi laisse la main à une autre tâche. */
export type TourMedia = {
  serialiser<R>(f: () => Promise<R>): Promise<R>;
  enSerie(): void;
  acceptee(): void;
  retour(ok: boolean): Promise<void>;
  annulation: AbortSignal;
};

export async function mediasEnParallele<T>(
  limite: 2 | 3,
  scenes: T[],
  disponible: (scene: T) => boolean,
  arret: () => boolean,
  lancer: (scene: T, tour: TourMedia) => Promise<boolean>,
) {
  let places: number = limite;
  const reste = [...scenes];
  const actives = new Set<Promise<void>>();
  const suspendre = new AbortController();
  // Un tour couvre la préparation jusqu’à l’acceptation, puis un autre couvre
  // la réception jusqu’à la fin de la transaction. Un refus avant acceptation garde son tour.
  let libre = Promise.resolve();
  function entrer() {
    const avant = libre;
    const tour = Promise.withResolvers<void>();
    libre = tour.promise;
    return avant.then(() => tour.resolve);
  }
  let erreur: unknown;
  const fini = () => arret() || suspendre.signal.aborted;
  async function produire(scene: T) {
    let sortir = await entrer();
    let enAttente = false;
    try {
      if (fini()) return;
      const ok = await lancer(scene, {
        annulation: suspendre.signal,
        async serialiser(f) {
          const liberer = await entrer();
          try {
            return await f();
          } finally {
            liberer();
          }
        },
        enSerie() {
          places = 1;
        },
        acceptee() {
          if (places === 1) return;
          enAttente = true;
          sortir();
        },
        async retour(ok) {
          // Un refus arrête aussi l’autre préparation, jamais le suivi d’une demande acceptée.
          if (!ok) suspendre.abort();
          if (enAttente) sortir = await entrer();
        },
      });
      if (!ok) suspendre.abort();
    } catch (e) {
      erreur ??= e;
      suspendre.abort();
    } finally {
      sortir();
    }
  }

  while (!fini() && (reste.length || actives.size)) {
    const i = actives.size < places ? reste.findIndex(disponible) : -1;
    if (i >= 0) {
      const tache = produire(reste.splice(i, 1)[0]).finally(() => actives.delete(tache));
      actives.add(tache);
    } else if (actives.size) await Promise.race(actives);
    else throw new Error('Référence manquante. Vérifie les scènes précédentes.');
  }
  await Promise.all(actives);
  if (erreur) throw erreur;
}
