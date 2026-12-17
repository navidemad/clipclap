import { direction, repliques, type Scene } from './parse';

// Le saut et les interactions à plusieurs sont les premiers candidats.
// Classer avant de filtrer pour ne pas proposer tout le film au fil des essais.
export function essais(scenes: Scene[], ready: Record<string, boolean>) {
  if (scenes.length < 2) return [];
  const [debut, ...suite] = scenes;
  const score = (s: Scene) => [
    Number(direction(s.vid).mode === 'action'),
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
  return [debut, difficile]
    .filter((s) => s.vid && !ready[`video:${s.n}`])
    .map((s) => ({
      n: s.n,
      titre: s.title,
      duree: s.dur,
      raison: s === debut ? 'Accroche' : direction(s.vid).mode === 'action' ? 'Mouvement complexe' : 'Scène à vérifier',
    }));
}
