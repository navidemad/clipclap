/* La page Visuels d’un film dont les images sont validées : ce qu’elle montre, dans quel ordre. */
type Visuel = { group: string; kind: string; out: string };

/** Les trois groupes de la page. */
export function rangees<J extends Visuel>(jobs: J[]) {
  const de = (group: string) => jobs.filter((job) => job.kind === 'image' && job.group === group);
  return { personnages: de('char'), images: de('scene'), miniature: de('mini') };
}

/** Le visuel ouvert : celui qu’on a choisi s’il existe encore, sinon la première image du film, puis la première planche.
    `mini` reste choisi sans tâche : le film n’a pas encore de miniature et la fiche propose de l’ajouter. */
export function visuelOuvert(choisi: string, jobs: Visuel[]) {
  const { personnages, images } = rangees(jobs);
  if (choisi === 'mini' || jobs.some((job) => job.kind === 'image' && job.out === choisi)) return choisi;
  return (images[0] ?? personnages[0])?.out ?? 'mini';
}
