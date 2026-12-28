/* Fil d'activité (par film dans la file de production, complet dans Debug), message éphémère et notification
   système quand l'onglet du studio n'est pas au premier plan. */

import { get, put } from './db';
import { restoreCopyMessage } from './delivery';
export interface Entry {
  at: number;
  text: string;
  error?: boolean;
  seen?: boolean;
  /** Absent pour les événements généraux et les historiques les plus anciens. */
  filmId?: string;
  /** Bilan d’une production : son erreur est réglée quand plus aucune tâche du film n’est en échec. */
  bilan?: true;
}
export const activity = $state<{ entries: Entry[] }>({ entries: [] });
export const toastState = $state<{ text: string; on: boolean }>({ text: '', on: false });

// Une confirmation plus récente ne doit pas masquer une consigne à corriger.
export const issue = $state<{ text: string; filmId?: string }>({ text: '' });
export function reportIssue(text: string, filmId?: string) {
  if (issue.text === text && issue.filmId === filmId) return;
  issue.text = text;
  issue.filmId = filmId;
  log(text, true, filmId);
}
let clearing = false;
let saveTimer: ReturnType<typeof setTimeout> | undefined;
export function log(text: string, error = false, filmId?: string, bilan = false) {
  activity.entries.unshift({ at: Date.now(), text, error, filmId, ...(bilan && { bilan }) });
  if (activity.entries.length > 400) activity.entries.length = 400;
  if (globalThis.window?.atelier) return; // La fenêtre garde la main sur le journal partagé.
  // Gardé entre deux ouvertures du studio : une production dure souvent plus longtemps que l'onglet
  scheduleSave();
}
export function markRead(entries: Entry[]) {
  const unread = entries.filter((entry) => entry.error && !entry.seen);
  if (!unread.length) return;
  for (const entry of unread) entry.seen = true;
  scheduleSave();
}
function scheduleSave() {
  clearTimeout(saveTimer);
  if (clearing) return;
  saveTimer = setTimeout(() => put('state', '__activity', $state.snapshot(activity.entries)).catch(() => {}), 500);
}
// Attendre la validation IndexedDB avant de retirer les lignes de chaque film.
// Les actions reçues entre-temps, même à la même milliseconde, restent dans le journal.
export async function clearActivity(entries: Entry[]) {
  if (clearing) throw new Error('Effacement en cours');
  const removed = new Set(entries);
  const remaining = () => activity.entries.filter((entry) => !removed.has(entry));
  const latest = activity.entries[0];
  clearing = true;
  clearTimeout(saveTimer);
  try {
    await put('state', '__activity', $state.snapshot(remaining()));
    const updated = latest !== activity.entries[0];
    activity.entries = remaining();
    clearing = false;
    if (updated) scheduleSave();
  } catch (error) {
    clearing = false;
    scheduleSave();
    throw error;
  }
}
export async function flushActivity() {
  if (clearing) throw new Error('Attends la fin de l’effacement du journal, puis réessaie.');
  clearTimeout(saveTimer);
  if (activity.entries.length) await put('state', '__activity', $state.snapshot(activity.entries));
}
export async function loadActivity() {
  const saved = await get<Entry[]>('state', '__activity').catch(() => undefined);
  if (Array.isArray(saved)) {
    for (const entry of saved) if (entry.error) entry.text = restoreCopyMessage(entry.text);
    activity.entries = [...activity.entries, ...saved].slice(0, 400);
  }
}
/** Prévient l'utilisateur hors de l'onglet (production longue laissée tourner) */
export function notify(text: string) {
  if (document.hidden) void window.studio?.notifier(text).catch(() => {});
}
let cancelToast: (() => void) | undefined;
export function toast(text: string) {
  cancelToast?.();
  toastState.text = text;
  toastState.on = true;
  let remaining = 3500;
  let start = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  function cancel() {
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', update);
  }
  function update() {
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
      remaining -= performance.now() - start;
    }
    if (document.hidden) return;
    start = performance.now();
    timer = setTimeout(() => {
      cancel();
      toastState.on = false;
    }, remaining);
  }
  cancelToast = cancel;
  document.addEventListener('visibilitychange', update);
  update();
}
export { clock } from './logs/filterLogs';
