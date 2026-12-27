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

export function mediaTitle(job: Job, jobs: Job[]) {
  if (job.group === 'mini') return `${job.proposition ? job.label : 'Miniature'} · ChatGPT`;
  const group = jobs.filter((j) => j.group === job.group && j.kind === job.kind);
  if (job.group === 'char') return `Planche ${group.findIndex((j) => j.id === job.id) + 1} sur ${group.length} · ${job.name}`;
  // Un ancien package peut avoir des trous dans les numéros de scène.
  const total = group.every((j, i) => j.n === i + 1) ? ` sur ${group.length}` : '';
  return `Scène ${job.n}${total} · ${job.kind === 'image' ? 'Image de départ' : 'Vidéo'}`;
}
