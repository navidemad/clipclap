/* Applique le geste proposé face à une erreur : le même depuis la carte d'une tâche et depuis « À régler ». */
import { toast } from './feedback.svelte';
import { type Job, production } from './production.svelte';
import type { Remedy } from './refs';
import { errText } from './util';

export async function applyRemedy(job: Job, r: Remedy) {
  try {
    if (r.action === 'collect') await production.collectOne(job.id);
    else if (r.action === 'help' || r.action === 'settings') window.dispatchEvent(new CustomEvent('studio:nav', { detail: r.action }));
  } catch (e) {
    toast(errText(e));
  }
}
