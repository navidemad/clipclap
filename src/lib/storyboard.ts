import { direction, repliques, type Scene } from './parse';

export function storyboard(scenes: Scene[]) {
  let total = 0;
  const plans = scenes.map((scene) => {
    const debut = total;
    total += scene.dur;
    const lignes = repliques(scene.vid);
    const { silent, mode } = direction(scene.vid, lignes);
    return {
      scene,
      debut,
      fin: total,
      lignes,
      jeu: { dialogue: 'Dialogue', action: 'Action', emotion: 'Émotion' }[mode] + (silent ? ' · Sans voix' : ''),
    };
  });
  return { plans, total, position: (temps: number) => plans.find((p) => p.fin > temps) ?? plans.at(-1) };
}
