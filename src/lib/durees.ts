import type { Direction } from './adaptation';
import { decoupage } from './decoupage';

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

/** Du plus court au plus long. Le nombre de scènes vient des règles envoyées à l’IA, pour le moteur vidéo choisi. */
export function formats(longues: boolean, conseil?: number): Format[] {
  const plan = (total: number) => {
    const { scenes = [], repartition = '' } = decoupage(total, longues) ?? {};
    return { scenes, repartition };
  };
  const liste: (Format & { ordre: number })[] = [
    // Le metaprompt impose trois scènes de 6 s, quel que soit le moteur.
    {
      ordre: 18,
      id: 'courte',
      titre: '18 s',
      detail: 'Une seule situation, une chute.',
      ...plan(18),
      scenes: [6, 6, 6],
      repartition: '3 × 6 s',
      option: 'courte',
    },
    { ordre: 45, id: '45', titre: '45 s', detail: 'Un conflit et son retournement.', ...plan(45), cible: 45 },
    {
      ordre: 77,
      id: 'auto',
      titre: 'Automatique',
      detail: '70 à 80 s, le format qui laisse vivre l’histoire.',
      ...plan(totalAuto(longues)),
    },
    { ordre: 100, id: 'longue', titre: '90 à 110 s', detail: 'Plus de personnages et de rebondissements.', ...plan(100), option: 'longue' },
  ];
  const total = conseil && decoupage(conseil, longues)?.total;
  if (total && !liste.some((f) => f.cible === total))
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
