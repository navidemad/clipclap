import type { Job } from './production.svelte';

export interface MediaProgress {
  id: string;
  title: string;
  since: number;
  stage: string;
  references?: number;
}

export function mediaTitle(job: Job, jobs: Job[]) {
  if (job.group === 'mini') return 'Miniature · ChatGPT';
  const group = jobs.filter((j) => j.group === job.group && j.kind === job.kind);
  if (job.group === 'char') return `Planche ${group.findIndex((j) => j.id === job.id) + 1} sur ${group.length} · ${job.name}`;
  // Un ancien package peut avoir des trous dans les numéros de scène.
  const total = group.every((j, i) => j.n === i + 1) ? ` sur ${group.length}` : '';
  return `Scène ${job.n}${total} · ${job.kind === 'image' ? 'Image de départ' : 'Vidéo'}`;
}
