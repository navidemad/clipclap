import { direction, repliques, rythmeParle, type Scene } from './parse';

// Plages du métaprompt par défaut. Un film importé peut avoir un autre rythme.
const ranges: Record<number, number[]> = { 6: [18, 27, 1, 2], 10: [30, 45, 2, 4], 15: [45, 65, 3, 6] };
export function dialogueCheck(scene: Pick<Scene, 'vid' | 'dur' | 'n' | 'realisation'>) {
  const { vid, dur, n } = scene;
  const lines = repliques(vid);
  const sizes = lines.map((line) => line.match(/[\p{L}\d]+(?:['’-][\p{L}\d]+)*/gu)?.length ?? 0);
  const count = sizes.reduce((a, b) => a + b, 0);
  const issues: string[] = [];
  const { mode, silent, conflict } = direction(scene, lines);
  if (silent) return { n, dur, count, lines, issues, silent };
  if (conflict) issues.push('Cette scène est annoncée muette mais contient du dialogue. Vérifie le scénario.');
  if (!count) issues.push('Aucune réplique reconnue. Vérifie le texte si la scène est parlée.');
  else {
    const rythme = rythmeParle(vid, lines.length);
    if (rythme === null) issues.push('Vérifie le rythme, les durées des gestes et des silences et le débit de chaque réplique.');
    if (rythme) {
      const disponible = Math.max(0, dur - rythme.reserve);
      let rapide = 0,
        lent = 0;
      for (const [i, mots] of sizes.entries()) {
        const debit = rythme.debits[i] ?? rythme.debits[0];
        const max = debit === 'posé' ? 2 : debit === 'naturel' ? 2.5 : 3;
        rapide += mots / max;
        lent += mots / (max - 0.5);
      }
      if (rapide > disponible + 1e-6)
        issues.push(
          'Risque de coupure. Il reste ' + Number(disponible.toFixed(2)) + ' s pour parler. Raccourcis les répliques ou prolonge la scène.',
        );
      else if (mode === 'dialogue' && lent + 0.5 < disponible)
        issues.push('Pause possible. Vérifie le temps laissé aux gestes et aux silences.');
    } else if (ranges[dur]) {
      const [min, max, low, high] = ranges[dur];
      if (count > max) issues.push(`Risque de coupure. Limite le dialogue à ${max} mots.`);
      if (mode === 'dialogue' && count < min) issues.push(`Pause possible. Vise au moins ${min} mots.`);

      if (mode === 'dialogue' && (lines.length < low || lines.length > high)) issues.push(`Prévois ${low} à ${high} répliques.`);
    }
    if (mode !== 'dialogue' && lines.length > 1) issues.push('Garde une seule réplique pour laisser le temps au geste.');
    sizes.forEach((size, i) => {
      if (size < 2 || size > 20) issues.push(`Réplique ${i + 1} · vise 2 à 20 mots.`);
    });
  }
  return { n, dur, count, lines, issues, silent };
}
