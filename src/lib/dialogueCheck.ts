import { repliques, type Scene } from './parse';

// Plages du métaprompt par défaut. Un film importé peut avoir un autre rythme.
const ranges: Record<number, number[]> = { 6: [18, 27, 1, 2], 10: [30, 45, 2, 4], 15: [45, 65, 3, 6] };
export function dialogueCheck({ vid, dur, n }: Pick<Scene, 'vid' | 'dur' | 'n'>) {
  const lines = repliques(vid);
  const sizes = lines.map((line) => line.match(/[\p{L}\d]+(?:['’-][\p{L}\d]+)*/gu)?.length ?? 0);
  const count = sizes.reduce((a, b) => a + b, 0);
  const issues: string[] = [];
  if (!count) issues.push('Aucune réplique reconnue. Vérifie le texte si la scène est parlée.');
  else {
    if (ranges[dur]) {
      const [min, max, low, high] = ranges[dur];
      if (count > max) issues.push(`Risque de coupure. Limite le dialogue à ${max} mots.`);
      if (count < min) issues.push(`Pause possible. Vise au moins ${min} mots.`);
      if (lines.length < low || lines.length > high) issues.push(`Prévois ${low} à ${high} répliques.`);
    }
    sizes.forEach((size, i) => {
      if (size < 2 || size > 20) issues.push(`Réplique ${i + 1} · vise 2 à 20 mots.`);
    });
  }
  return { n, dur, count, lines, issues };
}
