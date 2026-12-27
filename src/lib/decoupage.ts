export const cibleValide = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 6 && n <= 600;

// Minimiser d'abord l'écart, puis préférer une accroche courte et le rythme moyen de la V9.
// En scènes longues, moins de vidéos à raccorder : 6 s seulement pour l'accroche, ou une ouverture à 10 s.
// Le total ne dépend jamais du rythme : une cible enregistrée reste valable si le moteur change.
export function decoupage(cible: number, longues = false) {
  if (!cibleValide(cible)) return;
  let meilleur = Infinity;
  let scenes: number[] = [];
  for (let longs = 0; longs * 15 <= cible + 3; longs++) {
    for (let moyens = 0; moyens * 10 + longs * 15 <= cible + 3; moyens++) {
      const base = longs * 15 + moyens * 10;
      const courts = Math.max(0, Math.round((cible - base) / 6));
      const total = base + courts * 6;
      if (!total || total > 600) continue;
      const nombre = courts + moyens + longs;
      const score =
        Math.abs(total - cible) * 10000 +
        Number(total > cible) * 1000 +
        (longues
          ? Number(!courts) +
            Math.max(0, courts - 2) +
            Number(longs === nombre) * 10 +
            Math.abs(nombre - total / 11) +
            Math.abs(longs - nombre * 0.4) * 0.8
          : Number(!courts) * 100 + Math.abs(nombre - total / 8) + Math.abs(longs - nombre / 10) * 0.4);
      if (score >= meilleur) continue;
      meilleur = score;
      scenes = [...Array(courts).fill(6), ...Array(moyens).fill(10), ...Array(longs).fill(15)];
    }
  }
  const total = scenes.reduce((a, b) => a + b, 0);
  const repartition = [6, 10, 15]
    .flatMap((d) => {
      const n = scenes.filter((s) => s === d).length;
      return n ? [n + ' × ' + d + ' s'] : [];
    })
    .join(' · ');
  return { total, scenes, repartition };
}
export function consigneDuree(cible?: number, longues = false) {
  const plan = cible && decoupage(cible, longues);
  // La règle elle-même reste dans le metaprompt : ce titre ne fait que l'activer.
  const rythme = longues ? 'SCÈNES LONGUES : applique la règle de ce nom du metaprompt.' : '';
  if (!plan) return rythme;
  return (
    (rythme && rythme + '\n') +
    'DURÉE CIBLE : ' +
    plan.total +
    ' s · ' +
    plan.scenes.length +
    ' scène(s) · ' +
    plan.repartition +
    '. Répartis les durées selon le récit. Ouvre si possible sur 6 s' +
    (longues ? '' : ', réserve les plans longs aux gestes complexes et aux réactions') +
    '. Respecte ce total dès la proposition et vérifie la somme dans le scénario.'
  );
}
