import type { Entry } from '../feedback.svelte';

export type LogFilter = 'all' | 'errors';
export const clock = (at: number) => new Date(at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

export function filterLogs(entries: Entry[], filter: LogFilter) {
  return filter === 'all' ? entries : entries.filter((entry) => entry.error);
}

export function formatLogs(entries: Entry[]) {
  return entries.map((entry) => `[${clock(entry.at)}] [${entry.error ? 'ERROR' : 'INFO'}] ${entry.text}`).join('\n');
}
