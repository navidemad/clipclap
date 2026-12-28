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

type Rang = { group: string };
/** Les images de départ, puis la miniature à part : les compter ensemble faisait lire 9, 10 ou 13 images selon l’endroit. */
export function nombreImages(jobs: Rang[]) {
  const images = jobs.filter((job) => job.group === 'scene').length;
  const minis = jobs.filter((job) => job.group === 'mini').length;
  return [images && `${images} image${images > 1 ? 's' : ''}`, minis && (minis > 1 ? `${minis} miniatures` : 'la miniature')]
    .filter(Boolean)
    .join(' et ');
}
/** Le même compte après un verbe : « Valider les 9 images et la miniature ». */
export const lesImages = (jobs: Rang[]) =>
  nombreImages(jobs)
    .replace(/^1 image/, 'l’image')
    .replace(/\d+ (?=images|miniatures)/g, 'les $&');

type Bord = { debut: number; fin: number };
/** Repère d’une bande qui défile : les images entières à l’écran. Une image coupée n’est pas encore vue. */
export function repereBande(place: number, visible: number, images: Bord[]) {
  const vue = ({ debut, fin }: Bord) => Math.min(fin, place + visible) - Math.max(debut, place);
  // Quelques pixels de marge : la bande a une bordure pour le focus et la molette ne s’arrête pas au pixel près.
  let rangs = images.flatMap((image, i) => (vue(image) >= image.fin - image.debut - 8 ? [i + 1] : []));
  // Bande plus étroite qu’une image : celle qui prend le plus de place.
  if (!rangs.length) rangs = [images.reduce((n, image, i) => (vue(image) > vue(images[n]) ? i : n), 0) + 1];
  const [de, a] = [rangs[0], rangs[rangs.length - 1]];
  return `${de === a ? `Image ${de}` : `Images ${de} à ${a}`} sur ${images.length}`;
}
