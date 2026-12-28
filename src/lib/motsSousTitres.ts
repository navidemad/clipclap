import type { Groupe, Mot } from './ass.ts';
import { type Cue, type Scene, subtitleCues } from './parse.ts';
import { emSousTitre, SUB_STYLE } from './planMontage.ts';
import { partagerVoix, type Timing } from './timing.ts';

/* Sous-titres mot par mot : un à trois mots en capitales, et le mot prononcé dans la couleur du personnage.
   L'aperçu et le film partent des mêmes groupes. */
// La ponctuation double française est précédée d'une espace : elle reste avec son mot.
export function decouperMots(text: string) {
  const mots: string[] = [];
  let ouvrant = '';
  for (const brut of text.split(/\s+/).filter(Boolean)) {
    if (/[\p{L}\d]/u.test(brut)) {
      mots.push(ouvrant + brut);
      ouvrant = '';
    } else if (/^[«“"(—–-]+$/.test(brut)) ouvrant += `${brut}\u00a0`;
    else if (mots.length) mots[mots.length - 1] += `\u00a0${brut}`;
  }
  // Une réplique sans aucun mot (« … ») s'affiche telle quelle : le film ne perd jamais un sous-titre prévu.
  if (!mots.length && text.trim()) return [text.trim()];
  return mots.map((m) => m.toLocaleUpperCase('fr'));
}
const finit = (mot: string) => /[.,;:!?…][»”")]*$/.test(mot);

// Une syllabe dure à peu près autant qu'une autre ; en français, la dernière avant une pause s'allonge.
const chiffres = /\d/g;
export function syllabes(mot: string) {
  const lettres = mot
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z]/g, ' ')
    .trim();
  const voyelles = lettres.match(/[aeiouy]+/g)?.length ?? 0;
  // « directeur » se termine par une consonne, « appelle » par un e muet.
  const muet = voyelles > 1 && /[^aeiouy](e|es|ent)$/.test(lettres) ? 1 : 0;
  return Math.max(1, voyelles - muet + (mot.match(chiffres)?.length ?? 0) * 1.5);
}

/** Place chaque mot dans la réplique : les pauses entendues servent d'abord à la ponctuation, puis aux mots voisins. */
export function minuterMots(mots: string[], { start, end }: Timing, voix: Timing[] = []): Mot[] {
  if (!mots.length) return [];
  const entendus = voix.map((p) => ({ start: Math.max(start, p.start), end: Math.min(end, p.end) })).filter((p) => p.end - p.start > 0.05);
  const sons = entendus.length ? entendus : [{ start, end }];
  const poids = mots.map((m, i) => syllabes(m) + (finit(m) || i === mots.length - 1 ? 0.5 : 0));
  const membres: number[][] = [[]];
  mots.forEach((mot, i) => {
    membres[membres.length - 1].push(i);
    if (finit(mot) && i < mots.length - 1) membres.push([]);
  });
  const temps = partagerVoix(
    membres.map((m) => m.reduce((total, i) => total + poids[i], 0)),
    sons,
    () => 0.4,
  );
  const debuts = membres.flatMap((membre, k) => {
    const { start: a, end: b } = temps[k];
    const dedans = sons.map((p) => ({ start: Math.max(a, p.start), end: Math.min(b, p.end) })).filter((p) => p.end > p.start);
    return partagerVoix(
      membre.map((i) => poids[i]),
      dedans.length ? dedans : [{ start: a, end: b }],
      () => 0.1,
    ).map((t) => t.start);
  });
  // Un mot reste actif jusqu'au suivant : l'œil ne perd pas la ligne pendant une respiration.
  debuts[0] = start;
  return mots.map((text, i) => ({ text, start: debuts[i], end: debuts[i + 1] ?? end }));
}

const largeur = 1 - (SUB_STYLE.marginL + SUB_STYLE.marginR) / SUB_STYLE.refWidth;
/** Capitales de Poppins ExtraBold : 0,65 em en moyenne, espacement compris, sur un cadre 9:16. */
const lettresParLigne = (font: number) => Math.floor((largeur * 9 * SUB_STYLE.refHeight) / (16 * 0.65 * emSousTitre(font)));

export function grouperMots(mots: Mot[], font: number): Mot[][] {
  const max = lettresParLigne(font);
  const groupes: Mot[][] = [];
  let longueur = 0;
  for (const [i, mot] of mots.entries()) {
    const groupe = groupes[groupes.length - 1];
    if (!groupe || groupe.length === 3 || longueur + 1 + mot.text.length > max || finit(mots[i - 1].text)) {
      groupes.push([mot]);
      longueur = mot.text.length;
    } else {
      groupe.push(mot);
      longueur += 1 + mot.text.length;
    }
  }
  return groupes;
}

export function groupesMots(
  scenes: Pick<Scene, 'vid' | 'dur' | 'timing' | 'voix'>[],
  font: number,
  couleur: (qui: string) => string,
  cues: Cue[] = subtitleCues(scenes),
): Groupe[] {
  const debuts = scenes.map((_, i) => scenes.slice(0, i).reduce((t, s) => t + s.dur, 0));
  return cues.flatMap((cue) => {
    const voix = scenes[cue.scene].voix?.map((p) => ({ start: p.start + debuts[cue.scene], end: p.end + debuts[cue.scene] }));
    return grouperMots(minuterMots(decouperMots(cue.text), cue, voix), font).map((mots) => ({
      start: mots[0].start,
      end: mots[mots.length - 1].end,
      mots,
      couleur: couleur(cue.qui),
      scene: cue.scene,
      echelle: Math.min(1, lettresParLigne(font) / mots.map((m) => m.text).join(' ').length),
    }));
  });
}
export const groupeA = (groupes: Groupe[], t: number) => groupes.find((g) => t >= g.start && t < g.end);
