// Le moteur et la file affichée suivent le même ordre : celui du film, sauf quand une image en attend une autre.
export function jobOrder<Job extends { out: string; refs: string[] }>(list: Job[], ready: Record<string, unknown>) {
  const pending = new Map<string, Job>();
  for (const j of list) if (!ready[j.out]) pending.set(j.out, j);
  const queue: Job[] = [];
  const suivante = () => [...pending.values()].find((j) => !j.refs.some((r) => pending.has(r)));
  for (let j = suivante(); j; j = suivante()) {
    pending.delete(j.out);
    queue.push(j);
  }
  return { queue, pending };
}

// La file est déjà triée par dépendances. Remonter depuis ses feuilles donne la longueur
// de la plus longue chaîne débloquée par chaque image. À égalité, garder l’ordre du film.
export function prioriserImages<T extends { out: string; refs: string[] }>(queue: T[], anticiper = false) {
  const profondeur = new Map<string, number>();
  const rang = (cle: string) => profondeur.get(cle) ?? 0;
  for (const j of queue.toReversed()) for (const ref of j.refs) profondeur.set(ref, Math.max(rang(ref), rang(j.out) + 1));
  // Donner à Claude les trois premières scènes au plus tôt, sans toucher aux dépendances.
  const debut = new Set(anticiper ? queue.filter((j) => j.out.startsWith('scene:')).slice(0, 3) : []);
  return queue.toSorted((a, b) => Number(debut.has(b)) - Number(debut.has(a)) || rang(b.out) - rang(a.out));
}

export function imagesIndependantes(lot: { out: string; refs: string[] }[]) {
  const { queue, pending } = jobOrder(lot, {});
  // Dans un ordre topologique, deux voisines sans lien direct peuvent avancer ensemble.
  return !pending.size && queue.some((j, i) => i > 0 && !j.refs.includes(queue[i - 1].out));
}

// Les raccords remontent toujours à une scène antérieure du montage. En parcourant le lot
// à rebours, chaque parent hérite uniquement de la branche la plus longue encore à tourner.
// Les durées demandées servent d’estimation. À égalité, conserver l’ordre du film.
export function prioriserWan<T extends { n?: number; duration?: number }>(lot: T[], raccord: (scene: T) => number | undefined) {
  const secondes = new Map<number | undefined, number>();
  const poids = (j: T) => (j.duration ?? 0) + (secondes.get(j.n) ?? 0);
  for (const j of lot.toReversed()) {
    const parent = raccord(j);
    if (parent != null) secondes.set(parent, Math.max(secondes.get(parent) ?? 0, poids(j)));
  }
  return lot.toSorted((a, b) => poids(b) - poids(a));
}
