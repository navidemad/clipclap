import type { Turn } from './draft.svelte';

/** Répliques de chaque scène, dans l’ordre. La rubrique finale est la seule liste destinée à la relecture : le récit peut citer les mêmes scènes. */
export function dialogues(tour: Pick<Turn, 'who' | 'text' | 'cut'>) {
  if (tour.cut || tour.who === 'me') return;
  const sections = tour.text.replace(/\r\n?/g, '\n').split(/^##[ \t]+Répliques[ \t]*$/im);
  if (sections.length !== 2) return;
  const blocs: string[][] = [];
  for (const ligne of sections[1].trim().split('\n')) {
    const texte = ligne.trim();
    if (!texte) continue;
    const scene = /^(?:#{3,6}\s+)?(\*\*)?Scène\s+([1-9]\d*)\1\s*:?$/i.exec(texte);
    if (scene) {
      if (Number(scene[2]) !== blocs.length + 1) return;
      blocs.push([]);
    } else {
      // Ne pas rattacher une scène mal formée ou une autre rubrique à la dernière réplique. « Scène muette. » est une réponse attendue.
      if (!blocs.length || /^(?:#|```|[-*\s_>]*sc[eè]ne\b(?!\s+muette))/i.test(texte)) return;
      blocs[blocs.length - 1].push(texte);
    }
  }
  if (!blocs.length || blocs.some((bloc) => !bloc.length)) return;
  return blocs.map((bloc) => bloc.join('\n'));
}

/** Comparer uniquement deux réponses consécutives, sans chercher une ancienne version qui « marche ». */
export function repliquesModifiees(tours: Turn[]) {
  const [avant, demande, apres] = tours.slice(-3);
  if (!apres || demande.who !== 'me' || (apres.ecriture?.etape && apres.ecriture.etape !== 'Modification')) return [];
  const a = dialogues(avant);
  const b = dialogues(apres);
  if (!a || !b || a.length !== b.length) return [];
  return b.flatMap((texte, i) => (a[i] === texte ? [] : [{ n: i + 1, avant: a[i], apres: texte }]));
}

// Encadrer la zone modifiée en temps linéaire, même si les mêmes mots ont changé de place.
export function passageModifie(texte: string, autre: string) {
  const mots = texte.split(/(\s+)/);
  const reference = autre.split(/(\s+)/);
  const limite = Math.min(mots.length, reference.length);
  let debut = 0;
  let fin = 0;
  while (debut < limite && mots[debut] === reference[debut]) debut++;
  while (fin < limite - debut && mots.at(-1 - fin) === reference.at(-1 - fin)) fin++;
  return {
    avant: mots.slice(0, debut).join(''),
    changement: mots.slice(debut, mots.length - fin).join(''),
    apres: mots.slice(mots.length - fin).join(''),
  };
}
