import type { Conn } from './production.svelte';

export type AccountsTone = 'ok' | 'bad' | 'checking' | 'unknown';

/** Les comptes en un mot, pour le pied de la barre latérale. Le pire état l'emporte :
    un compte à vérifier ne doit jamais se cacher derrière « Comptes prêts ». */
export function accountsSummary(states: Conn[]): { tone: AccountsTone; label: string } {
  const bad = states.filter((s) => s === 'bad').length;
  if (bad) return { tone: 'bad', label: `${bad} à vérifier` };
  if (states.includes('checking')) return { tone: 'checking', label: 'Vérification…' };
  if (states.length && states.every((s) => s === 'ok')) return { tone: 'ok', label: 'Comptes prêts' };
  return { tone: 'unknown', label: 'Comptes' };
}
