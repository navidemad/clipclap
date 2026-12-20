/* Applique le geste proposé face à une erreur : le même depuis la carte d'une tâche et depuis « À régler ». */
import { tick } from 'svelte';
import { desktop } from './bureau.svelte';
import { type Job, production } from './production.svelte';
import type { Remedy } from './refs';

export async function applyRemedy(job: Job, r: Remedy): Promise<void> {
  try {
    if (r.action === 'connect') {
      if (desktop.disponible) return await desktop.connecter(job.lane === 'gpt' ? 'codex' : job.lane);
      return applyRemedy(job, { action: 'help', target: 'account', label: r.label });
    }
    if (r.action === 'collect') await production.collectOne(job.id);
    else if (r.action === 'retry') {
      if (!production.awaitingResult(job) && production.st(job).st === 'err') await production.runOne(job.id);
    } else {
      window.dispatchEvent(new CustomEvent('studio:nav', { detail: r.action === 'help' ? 'accounts' : 'settings' }));
      await tick();
      const id =
        r.action === 'settings'
          ? `delay-${job.kind}`
          : r.target === 'account'
            ? `account-${job.lane === 'gpt' ? 'codex' : job.lane}`
            : r.target;
      const control = document.getElementById(id);
      const target = !control || control.matches(':disabled') ? document.getElementById('tAcp') : control;
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: 'center' });
    }
  } catch (e) {
    production.report(e);
  }
}
