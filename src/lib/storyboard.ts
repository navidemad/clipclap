import { direction, mouvements, repliques, type Scene } from './parse';

export function storyboard(scenes: Scene[]) {
  let total = 0;
  const gestes = mouvements(scenes);
  const plans = scenes.map((scene, i) => {
    const debut = total;
    total += scene.dur;
    const lignes = repliques(scene.vid);
    const { silent, mode } = direction(scene.vid, lignes);
    return {
      scene,
      mouvement: gestes[i],
      debut,
      fin: total,
      lignes,
      jeu: { dialogue: 'Dialogue', action: 'Action', emotion: 'Émotion' }[mode] + (silent ? ' · Sans voix' : ''),
    };
  });
  const position = (temps: number) => plans.find((p) => p.fin > temps) ?? plans.at(-1);
  function phase(temps: number) {
    const plan = position(temps);
    if (!plan) return;
    const phases = plan.mouvement.phases;
    return phases.find((p) => plan.debut + p.fin > temps) ?? phases.at(-1);
  }
  return { plans, total, position, phase };
}
