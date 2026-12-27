import type { Job } from './production.svelte';

export interface MediaProgress {
  id: string;
  title: string;
  since: number;
  stage: string;
  references?: number;
  /** Demande partie : durée habituelle si on la connaît, et délai avant abandon, en ms. */
  habituel?: number;
  limite?: number;
}

/** Ce qu’on peut dire de l’attente. Le délai d’abandon n’est pas une durée prévue : il ne s’annonce que comme une limite. */
export function attente({ since, habituel, limite }: Pick<MediaProgress, 'since' | 'habituel' | 'limite'>, now: number) {
  if (!limite) return '';
  const max = `ClipClap attend jusqu’à ${Math.round(limite / 60000)} min`;
  if (!habituel) return max;
  if (now - since > habituel * 1.5) return `Plus long que d’habitude. ${max}`;
  return `Environ ${Math.max(1, Math.round(habituel / 60000))} min d’habitude`;
}

/** « Environ 12 min restantes ». Au-delà d’un quart d’heure, à cinq minutes près : plus fin ferait croire à une mesure exacte. */
function environ(ms: number) {
  if (ms <= 0) return 'Presque fini, un peu plus long que d’habitude';
  if (ms < 60_000) return 'Environ une minute restante';
  const brut = Math.round(ms / 60_000);
  const minutes = brut > 15 ? Math.round(brut / 5) * 5 : brut;
  if (minutes < 60) return `Environ ${minutes} min restante${minutes > 1 ? 's' : ''}`;
  return `Environ ${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60}` : ''} restantes`;
}

/**
 * Temps restant d’un lot, d’après la durée des fichiers déjà reçus dans ce film (`mesure`, en ms). Sans mesure, rien n’est inventé.
 * `ecoules` : temps déjà passé sur chaque demande en cours. Elles donnent aussi le nombre de demandes menées à la fois.
 * `part` dessine une barre approximative : elle n’est jamais pleine tant qu’un fichier manque.
 */
export function estimerLot({
  recus,
  ecoules,
  aVenir,
  mesure,
  video,
}: {
  recus: number;
  ecoules: number[];
  aVenir: number;
  mesure?: number;
  video: boolean;
}) {
  const total = recus + ecoules.length + aVenir;
  if (total === recus) return;
  if (!mesure)
    return {
      texte: total > 1 ? `Temps restant : première estimation après la première ${video ? 'vidéo' : 'image'}` : '',
      part: recus / total,
    };
  const places = ecoules.length ? ecoules.map((ms) => Math.max(0, mesure - ms)) : [0];
  for (let i = 0; i < aVenir; i++) places[places.indexOf(Math.min(...places))] += mesure;
  const avance = ecoules.reduce((t, ms) => t + Math.min(0.9, ms / mesure), 0);
  return { texte: environ(Math.max(...places)), part: (recus + avance) / total };
}

export function mediaTitle(job: Job, jobs: Job[]) {
  if (job.group === 'mini') return `${job.proposition ? job.label : 'Miniature'} · ChatGPT`;
  const group = jobs.filter((j) => j.group === job.group && j.kind === job.kind);
  if (job.group === 'char') return `Planche ${group.findIndex((j) => j.id === job.id) + 1} sur ${group.length} · ${job.name}`;
  // Un ancien package peut avoir des trous dans les numéros de scène.
  const total = group.every((j, i) => j.n === i + 1) ? ` sur ${group.length}` : '';
  return `Scène ${job.n}${total} · ${job.kind === 'image' ? 'Image de départ' : 'Vidéo'}`;
}
