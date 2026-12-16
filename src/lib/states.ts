import Circle from '@lucide/svelte/icons/circle';
import AlertCircle from '@lucide/svelte/icons/circle-alert';
import CheckCircle2 from '@lucide/svelte/icons/circle-check';
import XCircle from '@lucide/svelte/icons/circle-x';
import Loader2 from '@lucide/svelte/icons/loader-circle';
import Minus from '@lucide/svelte/icons/minus';
import SearchX from '@lucide/svelte/icons/search-x';
import AlertTriangle from '@lucide/svelte/icons/triangle-alert';

// Les clés de suivi du film restent distinctes des noms publics de StatusBadge.
export const STATES = {
  ready: { status: 'ready', icon: CheckCircle2, word: 'prête', cls: 'bg-success/15 text-success border-success/25' },
  run: { status: 'running', icon: Loader2, word: 'en cours', cls: 'bg-info/15 text-info border-info/25' },
  late: { status: 'to_recover', icon: AlertCircle, word: 'à récupérer', cls: 'bg-warning/15 text-warning border-warning/25' },
  unfound: { status: 'unfound', icon: SearchX, word: 'introuvable', cls: 'bg-warning/15 text-warning border-warning/25' },
  err: { status: 'error', icon: XCircle, word: 'échec', cls: 'bg-danger/15 text-danger border-danger/25' },
  blocked: { status: 'blocked', icon: AlertTriangle, word: 'bloquée', cls: 'bg-danger/15 text-danger border-danger/25' },
  todo: { status: 'pending', icon: Circle, word: 'à faire', cls: 'bg-fg/5 text-fg-muted border-border-subtle' },
  absent: { status: 'missing', icon: Minus, word: 'absente', cls: 'bg-fg/5 text-fg-subtle border-border-subtle' },
} as const;
export type StateKey = keyof typeof STATES;
export type Status = (typeof STATES)[StateKey]['status'];
/** État affiché d'une tâche à partir de son fichier et de son suivi */
export function stateOf(exists: boolean, ready: boolean, st?: string, pending = false, failed = false): StateKey {
  if (!exists) return 'absent';
  if (st === 'err' && pending) return failed ? 'unfound' : 'late';
  if (ready) return 'ready';
  if (st === 'run' || st === 'err' || st === 'blocked') return st;
  return 'todo';
}
/** État d'une tâche sur sa carte : une génération en cours se voit même quand un ancien fichier est prêt (« Refaire ») */
export const cardState = (ready: boolean, st?: string, pending = false, failed = false): StateKey =>
  st === 'run' ? 'run' : stateOf(true, ready, st, pending, failed);
/** Mot de l'état en début de phrase : « Prête », « À faire » */
export const stateWord = (k: StateKey) => STATES[k].word.replace(/^./, (c) => c.toUpperCase());
