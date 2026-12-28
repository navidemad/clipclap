import { get } from './db';
import type { Turn } from './draft.svelte';
import type { StoredPkg } from './production.svelte';
import { brouillonDuFilm } from './sourceFilm';

/**
 * Le scénario tel que l’IA l’a écrit : sa dernière rédaction et ses suites, sans les échanges d’avant. Vide si le brouillon
 * date d’avant le nom des étapes : une suite y ressemble à un début, et un texte tronqué passerait pour complet.
 */
export function texteDesTours(tours: Turn[]): string {
  const etapes = tours.map((t) => t.ecriture?.etape);
  const debut = etapes.findLastIndex((e) => e === 'Scénario' || e === 'Réécriture');
  if (debut < 0) return '';
  return tours
    .filter((_, i) => i === debut || (i > debut && etapes[i] === 'Suite'))
    .map((t) => t.text.replace(/^\s*\[SUITE\]\s*$/gim, '').trim())
    .join('\n\n');
}

/** Le scénario enregistré, remis en texte : un titre par ligne `#`, une consigne par bloc de code. */
export function texteDuHtml(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return [...doc.querySelectorAll('h1,h2,h3,h4,p,pre,li')]
    .filter((e) => e.tagName !== 'LI' || !e.querySelector('p,pre'))
    .map((e) => {
      if (e.tagName === 'PRE') return `\`\`\`\n${(e.textContent ?? '').trim()}\n\`\`\``;
      const texte = (e.textContent ?? '').trim();
      return texte && /^H/.test(e.tagName) ? `${'#'.repeat(Number(e.tagName[1]))} ${texte}` : texte;
    })
    .filter(Boolean)
    .join('\n\n');
}

/** Texte complet d’un film. `original` : la réponse de l’IA ; sinon le scénario enregistré, corrections comprises. */
export async function texteDuFilm(id: string): Promise<{ texte: string; original: boolean }> {
  const film = await get<StoredPkg>('pkgs', id);
  if (!film) throw new Error('Film introuvable');
  const texte = texteDesTours((await brouillonDuFilm(film))?.turns ?? []);
  return texte ? { texte, original: true } : { texte: texteDuHtml(film.html), original: false };
}
