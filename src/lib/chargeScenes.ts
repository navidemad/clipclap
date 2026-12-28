import { DEBIT_MAX, nombreMots } from './dialogueCheck';
import type { Turn } from './draft.svelte';
import { dialogues } from './repliquesModifiees';

/* Une relecture a ajouté une menace à une scène de 10 s « sans changer les durées » : 9 s de paroles, et plus le temps du geste
   (« La Consigne », 28 décembre 2026). Le compte se fait ici, sur la proposition, avant d’écrire le scénario. */

export interface ChargeScene {
  scene: number;
  duree: number;
  /** Temps de parole au plus vite, en secondes : débit de la fiche de chaque personnage, vif sans choix. */
  paroles: number;
}
/** Part de la scène laissée à la parole, comme dans le metaprompt et la relecture : dix mots posés tiennent en 6 s, pas onze. */
const PART_PAROLE = 0.85;

const plier = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/[’‘]/g, "'").toLowerCase();
const debits: Record<string, number> = { pose: DEBIT_MAX.posé, lent: DEBIT_MAX.posé, naturel: DEBIT_MAX.naturel };

/** Durée écrite dans le titre de la scène : « ## Scène 3 | La menace (10 s, 23 h 50) ». Deux temps, comme « de 6 à 10 s », ne disent rien. */
function dureeDuTitre(ligne: string) {
  const temps = [...ligne.matchAll(/(\d+(?:[.,]\d+)?)\s*s(?:ec(?:ondes?)?\.?)?(?!\p{L})/giu)].map((m) => Number(m[1].replace(',', '.')));
  if (new Set(temps).size !== 1 || /\d\s*(?:s\s*)?(?:à|-|–|→)\s*\d/i.test(ligne)) return;
  // Le Studio ne fait écrire que ces durées : une autre valeur est un repère dans le film, pas une durée.
  return [6, 10, 15].includes(temps[0]) ? temps[0] : undefined;
}

/** Débit de chaque personnage : le premier écrit après son nom, dans sa ligne ou dans sa fiche. */
function lireDebits(fiches: string[], noms: string[], trouves: Map<string, number>) {
  let actuel: string | undefined;
  for (const ligne of fiches.map(plier)) {
    const tete = ligne.replace(/^[\s|>*_#-]+/, '').split(/[,:|(—–]/)[0];
    actuel = noms.find((nom) => new RegExp(`(?<![a-z])${nom.replace(/[^a-z0-9]+/g, '.+')}(?![a-z])`).test(tete)) ?? actuel;
    const debit = ligne.match(/debit\s+(?:\w+\s+)?(pose|lent|naturel|vif|rapide)/)?.[1];
    if (actuel && debit && !trouves.has(actuel)) trouves.set(actuel, debits[debit] ?? DEBIT_MAX.vif);
  }
}
/** Qui parle et combien de mots, sans les indications de jeu. */
function mesurer(ligne: string) {
  const [, qui, dit] = /^([^:«"“]+?)\s*:\s*(.+)$/.exec(ligne.replace(/\*\*|__/g, '').replace(/^[-*\s]+/, '')) ?? [];
  if (!qui || /muet|silence|aucun/i.test(qui)) return [];
  const cite = [...dit.matchAll(/[«"“]([^»"”]*)[»"”]/g)].map((m) => m[1]).join(' ');
  return [{ qui: plier(qui.replace(/\(.*/, '')).trim(), mots: nombreMots(cite || dit.replace(/\([^)]*\)/g, ' ')) }];
}

type Tour = Pick<Turn, 'who' | 'text' | 'cut'>;
/** Temps de parole de chaque scène de la dernière version, si sa durée se lit. Une scène illisible manque, elle ne vaut pas zéro. */
export function chargeScenes(tours: Tour[]): ChargeScene[] {
  const dernier = tours.at(-1);
  const scenes = dernier && dialogues(dernier);
  if (!scenes) return [];
  const parlees = scenes.map((texte) => texte.split('\n').flatMap(mesurer));
  const noms = [...new Set(parlees.flat().map((r) => r.qui))].filter(Boolean);
  const durees = new Map<number, number | undefined>();
  const vitesses = new Map<string, number>();
  // Une modification ne redonne souvent que les scènes changées : le reste se lit dans la version d’avant, si elle a les mêmes scènes.
  for (const tour of tours.toReversed()) {
    if (tour.who === 'me') continue;
    if (dialogues(tour)?.length !== scenes.length) break;
    const recit = tour.text.split(/^##[ \t]+Répliques[ \t]*\r?$/im)[0].split(/\r?\n/);
    const titres = recit.map((ligne) => Number(/^[^\p{L}\d]*sc[èe]ne\s+(\d+)(?!\d)/iu.exec(ligne)?.[1] ?? 0));
    const debut = titres.findIndex(Boolean);
    lireDebits(debut < 0 ? recit : recit.slice(0, debut), noms, vitesses);
    const nouvelles = new Map<number, number | undefined>();
    for (const [i, n] of titres.entries()) if (n && !nouvelles.has(n)) nouvelles.set(n, dureeDuTitre(recit[i]));
    for (const [n, duree] of nouvelles) if (!durees.has(n)) durees.set(n, duree);
  }
  return parlees.flatMap((repliques, i) => {
    const duree = durees.get(i + 1);
    if (!duree) return [];
    const paroles = repliques.reduce((total, { qui, mots }) => total + mots / (vitesses.get(qui) ?? DEBIT_MAX.vif), 0);
    return [{ scene: i + 1, duree, paroles: Math.round(paroles * 10) / 10 }];
  });
}
export const scenesTropPleines = (tours: Tour[]) => chargeScenes(tours).filter(({ duree, paroles }) => paroles > duree * PART_PAROLE);

const secondes = (n: number) => `${n.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} s`;
export const direCharge = ({ scene, duree, paroles }: ChargeScene) =>
  `Scène ${scene} : environ ${secondes(paroles)} de paroles sur ${secondes(duree)}.`;
/** Demande envoyée à l’IA qui écrit, avec les secondes à respecter : sans elles, elle allonge une scène sans raccourcir l’autre. */
export const demandeAlleger = (scenes: ChargeScene[]) =>
  [
    scenes.length > 1
      ? 'Ces scènes sont trop pleines, il ne reste pas le temps des gestes :'
      : 'Une scène est trop pleine, il ne reste pas le temps des gestes :',
    ...scenes.map((s) => `- ${direCharge(s)} Vise ${secondes(Math.floor(s.duree * PART_PAROLE * 10) / 10)} au plus.`),
    'Raccourcis des répliques, ou allonge la scène en prenant les secondes à une autre qui a de la place. Garde l’histoire, les menaces, le geste important de chaque scène et la durée totale.',
  ].join('\n');
