/* Ce qu’un média remplacé retire du film : calcul et phrases, sans état ni Svelte. */
type Maillon = { group: string; kind: string; n?: number; out: string; refs: string[]; charRefs?: string[] };

/** Tout ce qui a été fait à partir de `out`, de proche en proche : une planche mène à ses images, puis à leurs vidéos. */
export function dependants<J extends Maillon>(out: string, jobs: J[]): J[] {
  const suite = new Map<string, J>();
  const parents = new Set([out]);
  // Un Set se parcourt avec ce qu’on y ajoute en route : chaque élément trouvé cherche à son tour ses descendants.
  for (const parent of parents) {
    for (const job of jobs) {
      if (parents.has(job.out) || ![...job.refs, ...(job.charRefs ?? [])].includes(parent)) continue;
      parents.add(job.out);
      suite.set(job.out, job);
    }
  }
  return jobs.filter((job) => suite.has(job.out));
}

const liste = (mots: (string | number)[]) => (mots.length > 1 ? `${mots.slice(0, -1).join(', ')} et ${mots.at(-1)}` : `${mots[0] ?? ''}`);

function media(jobs: Maillon[], un: string, plusieurs: string) {
  if (!jobs.length) return [];
  const scenes = liste(jobs.map((job) => job.n ?? 0));
  return [jobs.length > 1 ? `les ${plusieurs} des scènes ${scenes}` : `${un} de la scène ${scenes}`];
}

/** Ce que l’utilisateur perd de vue en remplaçant `out`, et ce qu’il lui restera à faire. Rien si rien n’en dépend. */
export function suites(out: string, jobs: Maillon[], ready: Record<string, boolean>) {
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
  return {
    nombre: retires.length,
    retire: `Le film perdra aussi ${noms}, ${un ? 'faite' : 'faites'} à partir de cette image.`,
    ensuite: `${un ? 'Elle restera' : 'Elles resteront'} dans les prises : tu pourras ${un ? 'la' : 'les'} reprendre, ou ${un ? 'la' : 'les'} refaire pour ${retires.length} génération${un ? '' : 's'} de plus.${videos.length ? ' Il faudra ensuite recréer le MP4.' : ''}`,
  };
}
export type Suites = NonNullable<ReturnType<typeof suites>>;
