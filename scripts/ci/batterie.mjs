/* Sur batterie, les essais vident le Mac en trois heures. Mesuré le 28 décembre 2026 sur M5 Pro : Vitest prend 163 à
   206 J de processeur en temps normal, 103 à 129 J en priorité basse, autant qu’en temps normal avec moins de processus.
   La suite complète attend donc le secteur (tour.mjs) et Vitest passe en priorité basse (vitest.mjs). */
import { execFileSync } from 'node:child_process';
import { setTimeout as patienter } from 'node:timers/promises';

const pmset = () => execFileSync('pmset', ['-g', 'batt'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });

/** La charge si ce Mac tourne sur sa batterie, sinon null. Dans le doute, null : ne jamais retenir une suite pour rien. */
export function batterie({ plateforme = process.platform, lire = pmset } = {}) {
  if (plateforme !== 'darwin') return null;
  try {
    const etat = lire();
    return etat.includes("'Battery Power'") ? { charge: etat.match(/(\d+)%/)?.[1] ?? '?' } : null;
  } catch {
    return null;
  }
}

/** Rend la main dès que le Mac est branché, tout de suite s’il l’est déjà. */
export async function attendreSecteur({ lire = batterie, dire = console.log, rythme = 10_000 } = {}) {
  const etat = lire();
  if (!etat) return;
  dire(
    `Le Mac est sur batterie (${etat.charge} %) : la suite partira seule une fois branché.\n  Pour ne pas attendre, relance la même commande avec STUDIO_BATTERIE=1 devant.`,
  );
  while (lire()) await patienter(rythme);
  dire('Le Mac est branché : la suite continue.');
}
