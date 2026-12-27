import { direction, repliques, type Scene } from './parse';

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
/** `voix` : la scène parlée la plus courte (`voiceSample`), l’essai conseillé. */
export function essais(scenes: Scene[], ready: Record<string, boolean>, voix?: number): Essai[] {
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
        ...(s === parlee ? ['si les voix te plaisent'] : []),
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
