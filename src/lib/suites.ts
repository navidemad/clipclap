/* Ce qu’un média remplacé retire du film : calcul et phrases, sans état ni Svelte. */
type Maillon = { group: string; kind: string; n?: number; out: string; refs: string[]; charRefs?: string[]; duration?: number };

/** Tout ce qui a été fait à partir de `out`, un média ou plusieurs, de proche en proche : une planche mène à ses images, puis à leurs vidéos. */
export function dependants<J extends Maillon>(out: string | string[], jobs: J[]): J[] {
  const depart = [out].flat();
  const enfants = new Map<string, J[]>();
  for (const job of jobs)
    for (const ref of [...job.refs, ...(job.charRefs ?? [])]) {
      const groupe = enfants.get(ref);
      if (groupe) groupe.push(job);
      else enfants.set(ref, [job]);
    }
  // Un Set se parcourt avec ce qu’on y ajoute en route : chaque élément trouvé cherche à son tour ses descendants.
  const suite = new Set(depart);
  for (const parent of suite) for (const enfant of enfants.get(parent) ?? []) suite.add(enfant.out);
  return jobs.filter((job) => !depart.includes(job.out) && suite.has(job.out));
}

const liste = (mots: (string | number)[]) => (mots.length > 1 ? `${mots.slice(0, -1).join(', ')} et ${mots.at(-1)}` : `${mots[0] ?? ''}`);

function media(jobs: Maillon[], un: string, plusieurs: string) {
  if (!jobs.length) return [];
  const scenes = liste(jobs.map((job) => job.n ?? 0));
  return [jobs.length > 1 ? `les ${plusieurs} des scènes ${scenes}` : `${un} de la scène ${scenes}`];
}

/** Ce que l’utilisateur perd de vue en remplaçant `out`, et ce qu’il lui restera à faire. Rien si rien n’en dépend. */
export function suites(out: string | string[], jobs: Maillon[], ready: Record<string, boolean>, prixVideos?: (secondes: number) => string) {
  const retires = dependants(out, jobs).filter((job) => ready[job.out]);
  if (!retires.length) return;
  const videos = retires.filter((job) => job.kind === 'video');
  const noms = liste([
    ...media(
      retires.filter((job) => job.kind === 'image' && job.group === 'scene'),
      'l’image',
      'images',
    ),
    ...media(videos, 'la vidéo', 'vidéos'),
    ...(retires.some((job) => job.group === 'mini') ? ['la miniature'] : []),
  ]);
  const un = retires.length === 1;
  // Une vidéo payée à la seconde ne se compte pas en générations d’abonnement.
  const prix = prixVideos?.(videos.reduce((total, job) => total + (job.duration ?? 0), 0));
  const depart = [out].flat();
  // Une planche ajoutée après coup : les images existantes n’ont pas pu la suivre.
  const nouvelle = depart.every((cle) => cle.startsWith('char:') && !ready[cle]);
  const plusieurs = depart.length > 1;
  const origine = nouvelle
    ? `sans ${plusieurs ? 'ces planches' : 'cette planche'}`
    : `à partir de ${plusieurs ? 'ces images' : 'cette image'}`;
  return {
    nombre: retires.length,
    /** Une ligne sous l’image, avant tout geste. Le détail attend la confirmation. */
    resume: `${noms.replace(/^./, (c) => c.toUpperCase())} en ${un ? 'dépend' : 'dépendent'}.`,
    retire: `Le film perdra ${nouvelle ? '' : 'aussi '}${noms}, ${un ? 'faite' : 'faites'} ${origine}.`,
    ensuite: `${un ? 'Elle restera' : 'Elles resteront'} dans les prises : tu pourras ${un ? 'la' : 'les'} reprendre, ou ${un ? 'la' : 'les'} refaire pour ${retires.length} génération${un ? '' : 's'} de plus${prix ? `, dont ${prix} de vidéo` : ''}.${videos.length ? ' Il faudra ensuite recréer le MP4.' : ''}`,
  };
}
export type Suites = NonNullable<ReturnType<typeof suites>>;
