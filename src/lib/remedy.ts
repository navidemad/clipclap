/* Applique le geste proposé face à une erreur : le même depuis la carte d'une tâche et depuis « À régler ». */
import { tick } from 'svelte';
import { desktop } from './bureau.svelte';
import { type Job, production } from './production.svelte';
import type { Remedy } from './refs';
import { estHiggsfield } from './tabs';

async function allerAuxReglages(page: 'accounts' | 'media', id: string) {
  window.dispatchEvent(new CustomEvent('studio:nav', { detail: page }));
  await tick();
  const control = document.getElementById(id);
  const target = !control || control.matches(':disabled') ? document.getElementById('tAcp') : control;
  // Un réglage replié sous sa ligne s’ouvre : arriver devant un titre fermé ne montrerait pas quoi faire.
  if (target?.matches('summary')) (target.parentElement as HTMLDetailsElement).open = true;
  target?.focus({ preventScroll: true });
  target?.scrollIntoView({ block: 'center' });
}
export const cleHiggsfield = () => allerAuxReglages('accounts', 'tHiggsfield');

export async function applyRemedy(job: Job, r: Remedy): Promise<void> {
  try {
    const site = production.site(job);
    if (r.action === 'connect') {
      if (desktop.disponible && !estHiggsfield(site)) return await desktop.connecter(site === 'gpt' ? 'codex' : site);
      return applyRemedy(job, { action: 'help', target: 'account', label: r.label });
    }
    if (r.action === 'collect') await production.collectOne(job.id);
    else if (r.action === 'retry') {
      if (!production.awaitingResult(job) && production.st(job).st === 'err') await production.runOne(job.id);
    } else {
      const id =
        r.action === 'settings' ? `delay-${job.kind}` : r.target === 'account' ? `account-${site === 'gpt' ? 'codex' : site}` : r.target;
      await allerAuxReglages(r.action === 'help' ? 'accounts' : 'media', id);
    }
  } catch (e) {
    production.report(e);
  }
}
