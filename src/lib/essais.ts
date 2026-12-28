import { continuitySource } from './continuity';
import { prioriserWan } from './jobOrder';
import { direction, type Package, repliques, type Scene } from './parse';
import { sceneReview } from './sceneReview';

/** Une vidéo à payer avant les autres. Une même scène peut répondre à plusieurs questions : elle ne se propose qu’une fois. */
export interface Essai {
  n: number;
  titre: string;
  duree: number;
  /** Ce que cette vidéo dira, à la suite de « Tu sauras ». */
  apprend: string[];
  conseille: boolean;
}

// Le saut et les interactions à plusieurs sont les premiers candidats.
// Classer avant de filtrer pour ne pas proposer tout le film au fil des essais.
/** `voix` : la scène parlée à tester, l’essai conseillé. */
export function essais(scenes: Scene[], ready: Record<string, boolean>, voix?: number, nom?: string): Essai[] {
  if (scenes.length < 2) return [];
  const [debut, ...suite] = scenes;
  const score = (s: Scene) => [
    Number(direction(s).mode === 'action'),
    s.refs
      .split('+')[0]
      .split(',')
      .filter((x) => x.trim()).length,
    repliques(s.vid).length,
    s.dur,
  ];
  const difficile = suite.reduce((a, b) => {
    const x = score(a);
    const y = score(b);
    const i = x.findIndex((v, k) => v !== y[k]);
    return i >= 0 && y[i] > x[i] ? b : a;
  });
  const parlee = scenes.find((s) => s.n === voix);
  return [...new Set([...(parlee ? [parlee] : []), debut, difficile])]
    .filter((s) => s.vid && !ready[`video:${s.n}`])
    .map((s, i) => ({
      n: s.n,
      titre: s.title,
      duree: s.dur,
      apprend: [
        ...(s === parlee ? [nom ? `si la voix de ${nom} te plaît` : 'si les voix te plaisent'] : []),
        ...(s === debut ? ['si le début donne envie de rester'] : []),
        ...(s === difficile
          ? [
              direction(s).mode === 'action'
                ? 'si le mouvement le plus difficile passe bien'
                : 'si la scène la plus délicate tient la route',
            ]
          : []),
      ],
      conseille: !i,
    }));
}

/** Ne jamais suggérer de payer un essai avec l’image fixe à la place du raccord du film. */
export function essaisHiggsfield(pkg: Package, ready: Record<string, boolean>, stale: Record<string, boolean>, manquants: number[]) {
  const { scenes, chars } = pkg;
  const parents = new Map(scenes.map(({ n }) => [n, continuitySource(pkg, n)]));
  const possible = (n: number) => {
    const parent = parents.get(n);
    return !manquants.includes(n) && (parent == null || (ready[`video:${parent}`] && !stale[`video:${parent}`]));
  };
  // Après une première prise, garder son écoute et les autres essais explicites, sans chercher une nouvelle voix.
  let voix: number | undefined;
  let nom = '';
  if (!scenes.some(({ n }) => ready[`video:${n}`])) {
    const frequence = new Map<string, number>();
    const lot = scenes.map((s) => {
      const { lines } = sceneReview(s, chars);
      const noms = [...new Set(lines.map((l) => l.name).filter(Boolean))];
      for (const nom of noms) frequence.set(nom, (frequence.get(nom) ?? 0) + 1);
      return { n: s.n, duration: s.dur, parle: lines.length > 0, noms };
    });
    // Au tarif le plus bas, écouter la voix présente dans le plus de scènes.
    // Le tri stable départage ensuite par la plus longue chaîne, puis par l’ordre du film.
    const poids = (nom: string) => frequence.get(nom) ?? 0;
    const premiere = (noms: string[]) => noms.toSorted((a, b) => poids(b) - poids(a))[0] ?? '';
    const choix = prioriserWan(lot, (s) => parents.get(s.n))
      .filter((s) => s.parle && possible(s.n))
      .map((s) => ({ ...s, nom: premiere(s.noms) }))
      .sort((a, b) => a.duration - b.duration || poids(b.nom) - poids(a.nom))[0];
    voix = choix?.n;
    nom = choix?.nom ?? '';
  }
  return essais(scenes, ready, voix, nom)
    .filter((e) => possible(e.n) && (!manquants.length || e.n === voix))
    .map((e, i) => ({ ...e, conseille: !i }));
}
