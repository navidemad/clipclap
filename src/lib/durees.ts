import type { Direction } from './adaptation';
import { decoupage } from './decoupage';

/** TikTok ne rémunère une vidéo qu’au-delà d’une minute : aucun format proposé ne descend plus bas. */
export const DUREE_MIN = 61;

/** Un format proposé, avec les scènes qu’il donne. `cible` et `option` disent ce qui s’enregistre ; ni l’un ni l’autre : automatique. */
export interface Format {
  id: string;
  titre: string;
  detail: string;
  scenes: number[];
  repartition: string;
  cible?: number;
  option?: Extract<Direction, 'courte' | 'longue'>;
}

/** Total du format par défaut du metaprompt (« Cible par défaut »), selon que le moteur accepte les scènes longues. */
export const totalAuto = (longues: boolean) => (longues ? 76 : 77);

/** Durée demandée à l’IA, telle qu’elle se lit à l’écran, et ses secondes pour comparer. */
export function dureeVisee({ options, cible }: { options: Direction[]; cible?: number }) {
  if (cible) return { nom: `${cible} s`, secondes: cible };
  if (options.includes('courte')) return { nom: '18 s', secondes: 18 };
  return options.includes('longue') ? { nom: '90 à 110 s', secondes: 100 } : { nom: '70 à 80 s', secondes: totalAuto(false) };
}

/** Durée d’un brouillon d’avant le minimum d’une minute. Elle reste choisie tant que le créateur n’en prend pas une autre. */
function ancienFormat(options: Direction[], cible?: number): Pick<Format, 'id' | 'titre' | 'cible' | 'option'> | undefined {
  if (cible) return cible < DUREE_MIN ? { id: 'ancienne', titre: `${cible} s`, cible } : undefined;
  return options.includes('courte') ? { id: 'ancienne', titre: '18 s', option: 'courte' } : undefined;
}

/** Du plus court au plus long. Le nombre de scènes vient des règles envoyées à l’IA, pour le moteur vidéo choisi. */
export function formats(longues: boolean, conseil?: number, avant: { options?: Direction[]; cible?: number } = {}): Format[] {
  const plan = (total: number) => {
    const { scenes = [], repartition = '' } = decoupage(total, longues) ?? {};
    return { scenes, repartition };
  };
  const liste: (Format & { ordre: number })[] = [
    {
      ordre: 77,
      id: 'auto',
      titre: 'Automatique',
      detail: '70 à 80 s, le format qui laisse vivre l’histoire.',
      ...plan(totalAuto(longues)),
    },
    { ordre: 100, id: 'longue', titre: '90 à 110 s', detail: 'Plus de personnages et de rebondissements.', ...plan(100), option: 'longue' },
  ];
  const ancien = ancienFormat(avant.options ?? [], avant.cible);
  if (ancien)
    liste.push({
      ordre: 0,
      ...ancien,
      detail: 'Ton choix d’avant. Trop court pour être rémunéré par TikTok.',
      // Le metaprompt impose trois scènes de 6 s à la version courte, quel que soit le moteur.
      ...(ancien.cible ? plan(ancien.cible) : { scenes: [6, 6, 6], repartition: '3 × 6 s' }),
    });
  const total = conseil && conseil >= DUREE_MIN && decoupage(conseil, longues)?.total;
  if (total)
    liste.push({ ordre: total, id: 'conseil', titre: `${total} s`, detail: 'Au plus près de ta source.', ...plan(total), cible: total });
  return liste.sort((a, b) => a.ordre - b.ordre).map(({ ordre, ...format }) => format);
}

/** Format affiché comme choisi. Une cible qui n’est dans aucun format est une durée sur mesure. */
export function formatChoisi(liste: Format[], options: Direction[], cible?: number) {
  if (cible) return liste.find((f) => f.cible === cible)?.id ?? 'mesure';
  return liste.find((f) => f.option && options.includes(f.option))?.id ?? 'auto';
}

/** « 7 × 6 s » ne se coupe jamais en fin de ligne. */
export const insecable = (repartition: string) => repartition.replaceAll(' × ', '\u00a0×\u00a0').replaceAll(' s', '\u00a0s');
