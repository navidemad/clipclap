import type { Fiche } from './sourceFilm';

/** Repères courts du scénario, toujours dans cet ordre. Le reste se lit, en blocs. */
const FAITS = ['Thème', 'Univers', 'Durée prévue', 'Scènes', 'Parties', 'Série', 'Épisode'];

/** Chaque ligne a déjà son icône : l’emoji écrit par l’IA devant la valeur ferait doublon. */
const sansEmoji = (texte: string) => texte.replace(/^(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\u200d|\ufe0f|\s)+(?=\S)/u, '');

/** Sépare ce qui se lit d’un coup d’œil de ce qui raconte. Un libellé inconnu raconte : il n’est jamais perdu. */
export function rangerFiche(lignes: Fiche['lignes']) {
  const propres = lignes.map(({ nom, valeur }) => ({ nom, valeur: sansEmoji(valeur) }));
  return {
    faits: propres.filter(({ nom }) => FAITS.includes(nom)).sort((a, b) => FAITS.indexOf(a.nom) - FAITS.indexOf(b.nom)),
    // « Objets : aucun » n’apprend rien : pas de bloc pour lui.
    recit: propres.filter(({ nom, valeur }) => !FAITS.includes(nom) && !/^aucune?\.?$/i.test(valeur)),
  };
}

const TERMES = /(?<!\p{L})(?:voix|accent|débit|timbre|diction|souffle|ton|rythme|volume|articulation|respiration|intonation)(?!\p{L})/giu;
/** Description d’une voix, découpée pour que ses repères (accent, débit, timbre…) ressortent. Rien n’est ajouté ni retiré. */
export function termesDeVoix(texte: string): { texte: string; fort: boolean }[] {
  const morceaux: { texte: string; fort: boolean }[] = [];
  let fin = 0;
  const pousser = (a: number, b: number, fort: boolean) => {
    if (b > a) morceaux.push({ texte: texte.slice(a, b), fort });
    fin = b;
  };
  // « voix adulte homme : » dit à elle seule de qui on parle : elle ressort entière.
  pousser(0, texte.match(/^[^:,.]{0,39}[^\s:,.](?=\s*:)/)?.[0].length ?? 0, true);
  for (const m of texte.matchAll(TERMES)) {
    if (m.index < fin) continue;
    pousser(fin, m.index, false);
    pousser(m.index, m.index + m[0].length, true);
  }
  pousser(fin, texte.length, false);
  return morceaux;
}
