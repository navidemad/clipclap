import { untrack } from 'svelte';
import type { Clip } from './quality';
import { recognize } from './speech';
import { words } from './timing';

export interface Dialogue {
  heard?: string;
  warning?: string;
}

export function compareDialogue(expected: string, heard: string): Dialogue {
  const actual = words(heard);
  if (!actual.length) return { warning: 'Aucune parole reconnue. Écoute la scène.' };
  const match = words(expected).join(' ') === actual.join(' ');
  return { heard, warning: match ? undefined : 'Dialogue différent selon Whisper. Réécoute la scène.' };
}

export class Dialogues {
  results = $state.raw<Record<string, Dialogue>>({});
  progress = $state('');
  private controller?: AbortController;

  watch(clips: Clip[]) {
    const previous = untrack(() => this.results);
    const keep: Record<string, Dialogue> = {};
    for (const { url } of clips) if (url && previous[url]) keep[url] = previous[url];
    this.results = keep;
    return () => this.stop();
  }

  stop() {
    this.controller?.abort();
    this.controller = undefined;
    this.progress = '';
  }

  async check(clips: Clip[]) {
    if (this.controller) return;
    this.controller = new AbortController();
    const { signal } = this.controller;
    try {
      for (const { url, n, line } of clips) {
        if (!url || !line) continue;
        const progress = (message: string) => {
          if (!signal.aborted) this.progress = `Scène ${n} · ${message}`;
        };
        progress('Lecture du son…');
        let result: Dialogue;
        try {
          const blob = await (await fetch(url, { signal })).blob();
          signal.throwIfAborted();
          const response = await recognize(blob, progress, { signal });
          result = compareDialogue(line, response.text);
        } catch {
          result = { warning: 'Écoute impossible. Vérifie le son et la connexion au premier téléchargement, puis réessaie.' };
        }
        if (signal.aborted) return;
        this.results = { ...this.results, [url]: result };
      }
    } finally {
      if (!signal.aborted) this.stop();
    }
  }
}
