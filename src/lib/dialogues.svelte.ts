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

/** Lettres à changer pour passer d’un texte à l’autre. */
function ecart(a: string, b: string) {
  let ligne = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const suivante = [i];
    for (let j = 1; j <= b.length; j++)
      suivante[j] = Math.min(ligne[j] + 1, suivante[j - 1] + 1, ligne[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    ligne = suivante;
  }
  return ligne[b.length];
}
const NOMBRE =
  /^(\d+|zero|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize|vingts?|trente|quarante|cinquante|soixante|cents?|mille)$/;
const nombres = (mots: string[]) => mots.filter((m) => NOMBRE.test(m)).join(' ');
/** Ce qui s’entend, à peu près : les finales muettes et « ai » ou « ei » pour « e » ne changent pas la voix. */
const sons = (mots: string[]) => mots.map((m) => m.replace(/[ae]i/g, 'e').replace(/(?<=.{2})(?:ent|[estdxz])+$/, '')).join('');
/** Whisper écrit « T’éviraient » pour « T’es viré ». L’écoute part seule : chaque faute d’orthographe proposerait de refaire une vidéo juste.
    Dans une longue réplique, moins d’un son sur douze peut différer. Une réplique courte et les nombres se comparent mot pour mot. */
function memesMots(prevu: string[], dit: string[]) {
  if (prevu.join(' ') === dit.join(' ')) return true;
  const attendu = sons(prevu);
  if (attendu.length < 30 || nombres(prevu) !== nombres(dit)) return false;
  return ecart(attendu, sons(dit)) < attendu.length / 12;
}

export function compareDialogue(expected: string, heard: string): Dialogue {
  const actual = spokenWords(heard);
  if (!actual.length) return { warning: 'Aucune parole reconnue. Écoute la scène.' };
  return { heard, warning: memesMots(spokenWords(expected), actual) ? undefined : 'Dialogue différent du texte prévu. Réécoute la scène.' };
}

function entendu(expected: string, speech: Recognition, accepted?: boolean): Dialogue {
  const result = { ...compareDialogue(expected, speech.text), speech, expected };
  return accepted ? { ...result, warning: undefined, accepted } : result;
}

export class Dialogues {
  results = $state.raw<Record<string, Dialogue>>({});
  progress = $state('');
  private controller?: AbortController;
  private ecoutees: Clip[] = [];

  /** `connus` : écoutes enregistrées avec le film, par adresse de fichier. Un texte corrigé se compare à la même écoute.
      Un autre fichier reçu ne coupe pas l’écoute en cours. Une prise écoutée qui change ou disparaît l’arrête. */
  watch(clips: Clip[], connus: Record<string, { speech: Recognition; accepted?: boolean }> = {}) {
    if (this.ecoutees.some((e) => !clips.some((c) => c.url === e.url && c.line === e.line))) this.stop();
    const previous = untrack(() => this.results);
    const keep: Record<string, Dialogue> = {};
    for (const { url, line } of clips) {
      if (!url) continue;
      const avant = previous[url];
      const connu = connus[url] ?? (avant?.speech && { speech: avant.speech });
      if (avant && (!avant.expected || avant.expected === line)) keep[url] = avant;
      else if (connu && line) keep[url] = entendu(line, connu.speech, connu.accepted);
    }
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

  /** `garder` : enregistre une écoute réussie avec le film. */
  async check(clips: Clip[], garder?: (clip: Clip & { url: string }, speech: Recognition) => Promise<unknown>) {
    if (this.controller) return;
    this.controller = new AbortController();
    const { signal } = this.controller;
    this.ecoutees = clips.filter(({ url, line }) => url && line);
    try {
      const { length: total } = this.ecoutees;
      for (const [i, clip] of this.ecoutees.entries()) {
        const { url, n, line } = clip;
        if (!url) continue;
        const progress = (message: string) => {
          // Le nom du modèle et ses Mo ne disent rien de l’avancement du film.
          const etat = message.includes('modèle') ? 'Préparation de l’écoute…' : message;
          if (!signal.aborted) this.progress = `Scène ${n} · ${i + 1} sur ${total} · ${etat}`;
        };
        progress('Lecture du son…');
        let result: Dialogue;
        try {
          const blob = await (await fetch(url, { signal })).blob();
          signal.throwIfAborted();
          const response = await recognize(blob, progress, {
            signal,
            timestamps: true,
            onModelLoad: () => progress('Préparation de l’écoute…'),
          });
          result = entendu(line, response);
        } catch {
          result = { warning: 'Écoute impossible. Vérifie le son et la connexion au premier téléchargement, puis réessaie.' };
        }
        if (signal.aborted) return;
        this.results = { ...this.results, [url]: result };
        // Un enregistrement refusé laisse le résultat à l’écran : l’écoute continue.
        if (result.speech) await garder?.({ ...clip, url }, result.speech).catch(() => {});
        if (signal.aborted) return;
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
