import { direction, repliques, rythmeParle, type Scene } from './parse';

/** Débits du métaprompt, en mots par seconde au plus. */
export const DEBIT_MAX: Record<string, number> = { posé: 2, naturel: 2.5, vif: 3 };
export const nombreMots = (texte: string) => texte.match(/[\p{L}\d]+(?:['’-][\p{L}\d]+)*/gu)?.length ?? 0;

/** Temps minimal de chaque réplique au débit de son personnage, vif sans choix. Un dialogue trop long se partage toute la scène. */
export function tempsParole({ vid, dur }: Pick<Scene, 'vid' | 'dur'>) {
  const lignes = repliques(vid);
  const debits = rythmeParle(vid, lignes.length)?.debits ?? ['vif'];
  const temps = lignes.map((ligne, i) => nombreMots(ligne) / DEBIT_MAX[debits[i] ?? debits[0]]);
  const total = temps.reduce((a, b) => a + b, 0);
  return total > dur ? temps.map((t) => (t * dur) / total) : temps;
}

// Plages du métaprompt par défaut. Un film importé peut avoir un autre rythme.
const ranges: Record<number, number[]> = { 6: [18, 27, 1, 2], 10: [30, 45, 2, 4], 15: [45, 65, 3, 6] };
export function dialogueCheck(scene: Pick<Scene, 'vid' | 'dur' | 'n' | 'realisation'>) {
  const { vid, dur, n } = scene;
  const lines = repliques(vid);
  const sizes = lines.map(nombreMots);
  const count = sizes.reduce((a, b) => a + b, 0);
  const issues: string[] = [];
  // Écart qui change la vidéo, et nombre de mots qui le corrige. Les autres remarques restent dans le détail.
  let allure: 'vite' | 'lent' | undefined;
  let mots: { min: number; max: number } | undefined;
  const { mode, silent, conflict } = direction(scene, lines);
  if (silent) return { n, dur, count, lines, issues, silent, allure, mots };
  if (conflict) issues.push('Cette scène est annoncée muette mais contient du dialogue. Vérifie le scénario.');
  if (!count) issues.push('Aucune réplique reconnue. Vérifie le texte si la scène est parlée.');
  else {
    const rythme = rythmeParle(vid, lines.length);
    if (rythme === null) issues.push('Vérifie le rythme, les durées des gestes et des silences et le débit de chaque réplique.');
    if (rythme) {
      const disponible = Math.max(0, dur - rythme.reserve);
      let rapide = 0,
        lent = 0;
      for (const [i, taille] of sizes.entries()) {
        const max = DEBIT_MAX[rythme.debits[i] ?? rythme.debits[0]];
        rapide += taille / max;
        lent += taille / (max - 0.5);
      }
      const plus = Math.floor((count * disponible) / rapide);
      mots = { min: Math.max(0, Math.min(plus, Math.ceil((count * (disponible - 0.5)) / lent))), max: plus };
      if (rapide > disponible + 1e-6) {
        allure = 'vite';
        issues.push(
          'Risque de coupure. Il reste ' + Number(disponible.toFixed(2)) + ' s pour parler. Raccourcis les répliques ou prolonge la scène.',
        );
      } else if (mode === 'dialogue' && lent + 0.5 < disponible) {
        allure = 'lent';
        issues.push('Pause possible. Vérifie le temps laissé aux gestes et aux silences.');
      }
    } else if (ranges[dur]) {
      const [min, max, low, high] = ranges[dur];
      mots = { min, max };
      if (count > max) {
        allure = 'vite';
        issues.push(`Risque de coupure. Limite le dialogue à ${max} mots.`);
      }
      if (mode === 'dialogue' && count < min) {
        allure = 'lent';
        issues.push(`Pause possible. Vise au moins ${min} mots.`);
      }

      if (mode === 'dialogue' && (lines.length < low || lines.length > high)) issues.push(`Prévois ${low} à ${high} répliques.`);
    }
    if (mode !== 'dialogue' && lines.length > 1) issues.push('Garde une seule réplique pour laisser le temps au geste.');
    sizes.forEach((size, i) => {
      if (size < 2 || size > 20) issues.push(`Réplique ${i + 1} · vise 2 à 20 mots.`);
    });
  }
  return { n, dur, count, lines, issues, silent, allure, mots };
}
