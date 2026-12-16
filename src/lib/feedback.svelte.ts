/* Fil d'activité (par film dans le tiroir, complet dans Dépannage), message éphémère et notification
   système quand l'onglet du studio n'est pas au premier plan. */
import { get, put } from './db';
export interface Entry {
  at: number;
  text: string;
  error?: boolean;
  /** Absent pour les événements généraux et les historiques antérieurs au tiroir. */
  filmId?: string;
}
export const activity = $state<{ entries: Entry[] }>({ entries: [] });
export const toastState = $state<{ text: string; on: boolean }>({ text: '', on: false });

let clearing = false;
let saveTimer: ReturnType<typeof setTimeout> | undefined;
export function log(text: string, error = false, filmId?: string) {
  activity.entries.unshift({ at: Date.now(), text, error, filmId });
  if (activity.entries.length > 400) activity.entries.length = 400;
  // Gardé entre deux ouvertures du studio : une production dure souvent plus longtemps que l'onglet
  scheduleSave();
}
function scheduleSave() {
  clearTimeout(saveTimer);
  if (clearing) return;
  saveTimer = setTimeout(() => put('state', '__activity', $state.snapshot(activity.entries)).catch(() => {}), 500);
}
// Attendre la validation IndexedDB avant de retirer les lignes de tous les tiroirs.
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
  if (Array.isArray(saved)) activity.entries = [...activity.entries, ...saved].slice(0, 400);
}
/** Prévient l'utilisateur hors de l'onglet (production longue laissée tourner) */
export function notify(text: string) {
  if (!document.hidden || !chrome.notifications) return;
  chrome.notifications.create({ type: 'basic', iconUrl: chrome.runtime.getURL('/icon128.png'), title: 'Studio local', message: text });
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
