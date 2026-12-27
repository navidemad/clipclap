import { untrack } from 'svelte';
import type { Clip } from './quality';
import { type Recognition, recognize } from './speech';
import { spokenWords } from './timing';

export interface Dialogue {
  accepted?: boolean;
  speech?: Recognition;
  expected?: string;
  heard?: string;
  warning?: string;
}

export function compareDialogue(expected: string, heard: string): Dialogue {
  const actual = spokenWords(heard);
  if (!actual.length) return { warning: 'Aucune parole reconnue. Écoute la scène.' };
  const match = spokenWords(expected).join(' ') === actual.join(' ');
  return { heard, warning: match ? undefined : 'Dialogue différent du texte prévu. Réécoute la scène.' };
}

export class Dialogues {
  results = $state.raw<Record<string, Dialogue>>({});
  progress = $state('');
  private controller?: AbortController;
  private ecoutees: Clip[] = [];

  /** Un autre fichier reçu ne coupe pas l’écoute en cours. Une prise écoutée qui change ou disparaît l’arrête. */
  watch(clips: Clip[]) {
    if (this.ecoutees.some((e) => !clips.some((c) => c.url === e.url && c.line === e.line))) this.stop();
    const previous = untrack(() => this.results);
    const keep: Record<string, Dialogue> = {};
    for (const { url, line } of clips)
      if (url && previous[url] && (!previous[url].expected || previous[url].expected === line)) keep[url] = previous[url];
    this.results = keep;
  }

  accept(url: string) {
    const current = this.results[url];
    if (!current?.warning || !current.heard) return;
    this.results = { ...this.results, [url]: { ...current, warning: undefined, accepted: true } };
  }

  stop() {
    this.controller?.abort();
    this.controller = undefined;
    this.ecoutees = [];
    this.progress = '';
  }

  async check(clips: Clip[]) {
    if (this.controller) return;
    this.controller = new AbortController();
    const { signal } = this.controller;
    this.ecoutees = clips.filter(({ url, line }) => url && line);
    try {
      for (const { url, n, line } of this.ecoutees) {
        if (!url) continue;
        const progress = (message: string) => {
          if (!signal.aborted) this.progress = `Scène ${n} · ${message}`;
        };
        progress('Lecture du son…');
        let result: Dialogue;
        try {
          const blob = await (await fetch(url, { signal })).blob();
          signal.throwIfAborted();
          const response = await recognize(blob, progress, { signal, timestamps: true });
          result = { ...compareDialogue(line, response.text), speech: response, expected: line };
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

// Garder la ponctuation et indiquer les mots absents de l’autre version.
export function differences(text: string, other: string) {
  const rest: string[] = spokenWords(other);
  return text.split(/(\s+)/).map((part) => {
    const changed = spokenWords(part)
      .map((word) => {
        const i = rest.indexOf(word);
        if (i < 0) return true;
        rest.splice(i, 1);
        return false;
      })
      .some(Boolean);
    return { part, changed };
  });
}
