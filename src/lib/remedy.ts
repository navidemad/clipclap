/* Applique le geste proposé face à une erreur : le même depuis la carte d'une tâche et depuis « À régler ». */
import { tick } from 'svelte';
import { compteDe } from './accounts';
import { desktop } from './bureau.svelte';
import { codeTache } from './erreurs';
import { type Job, production } from './production.svelte';
import { type Remedy, remedies } from './refs';
import { nomCompte, type Site } from './tabs';

async function allerAuxComptes(id: string) {
  window.dispatchEvent(new CustomEvent('studio:nav', { detail: 'accounts' }));
  await tick();
  const control = document.getElementById(id);
  const target = !control || control.matches(':disabled') ? document.getElementById('tAcp') : control;
  // Un réglage replié sous sa ligne s’ouvre : arriver devant un titre fermé ne montrerait pas quoi faire.
  if (target?.matches('summary')) (target.parentElement as HTMLDetailsElement).open = true;
  target?.focus({ preventScroll: true });
  target?.scrollIntoView({ block: 'center' });
}
export const cleHiggsfield = () => allerAuxComptes('tHiggsfield');
export const compteDreamina = () => allerAuxComptes('account-seedance');

/** Ouvre la connexion d’un service. Un compte qui répond aussitôt se vérifie ici, les autres au retour dans l’app. */
export async function connecterCompte(site: Site) {
  const compte = compteDe(site);
  if (compte && (await desktop.connecter(compte))) await production.checkConnections(site, true);
}

/** Gestes proposés après l’échec d’une tâche, le plus utile d’abord. */
export function gestesPour(job: Job): Remedy[] {
  const s = production.st(job);
  const site = production.site(job);
  if (s.st !== 'err') return [];
  return remedies(codeTache(s), production.service(job), s.pendingResult, production.conn[site] === 'ok', nomCompte(site));
}

export async function applyRemedy(job: Job, r: Remedy): Promise<void> {
  try {
    const site = production.site(job);
    if (r.action === 'connect') {
      if (desktop.disponible && compteDe(site)) return await connecterCompte(site);
      return applyRemedy(job, { action: 'help', target: 'account', label: r.label });
    }
    if (r.action === 'collect') await production.collectOne(job.id);
    else if (r.action === 'retry') {
      if (!production.awaitingResult(job) && production.st(job).st === 'err') await production.runOne(job.id);
    } else if (r.action === 'help') {
      await allerAuxComptes(r.target === 'account' ? `account-${compteDe(site) ?? site}` : r.target);
    }
  } catch (e) {
    production.report(e);
  }
}
