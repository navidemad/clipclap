import type { LigneCout, MoteurHiggsfield } from '../../src/lib/platform/contrat.ts';

/**
 * Trace locale d'une demande acceptée. `usd` est le prix accepté, hors promotion. `fin` manque tant que le résultat est inconnu.
 * Les demandes d'avant le 27 décembre 2026 n'ont que `suivi` et `le`.
 */
export type TraceDemande = { suivi: string; le: number; modele?: MoteurHiggsfield; usd?: number; fin?: 'prete' | 'nulle' };
/** Une heure du relevé, pour un modèle. Higgsfield ne détaille pas chaque vidéo. */
export type Releve = { debut: number; modele: string; nombre: number; usd: number };
export type TentativeVideo = { id: string; tache: string };

const HEURE = 3600 * 1000;
const FENETRES = [HEURE, 24 * HEURE];
const nombre = (v: unknown) => (typeof v === 'string' && v.trim() ? Number(v) : typeof v === 'number' ? v : Number.NaN);

/** Lit une page de `GET /models/usage`. Une forme inconnue est refusée : un coût ne se devine pas. */
export function lireReleve(reponse: unknown): Releve[] {
  const { time_series } = (reponse ?? {}) as { time_series?: unknown };
  if (!Array.isArray(time_series)) throw new Error('Relevé Higgsfield illisible.');
  return time_series.flatMap(({ bucket, results }: { bucket?: unknown; results?: unknown }) => {
    // Reçu sans fuseau (« 2026-12-27T02:00:00 ») : c'est de l'UTC, pas l'heure de l'ordinateur.
    const debut = typeof bucket === 'string' ? Date.parse(/Z|[+-]\d\d:?\d\d$/.test(bucket) ? bucket : `${bucket}Z`) : Number.NaN;
    if (!Number.isFinite(debut) || !Array.isArray(results)) throw new Error('Relevé Higgsfield illisible.');
    return results.map((r: Record<string, unknown>) => {
      const ligne = { debut, modele: String(r?.model), nombre: nombre(r?.quantity), usd: nombre(r?.cost) };
      if (r?.currency !== 'USD' || !(ligne.nombre >= 0) || !(ligne.usd >= 0)) throw new Error('Relevé Higgsfield illisible.');
      return ligne;
    });
  });
}

/**
 * Identifiant de chaque ligne du bilan. Les anciens films ne l'ont pas gardé : leurs demandes sont dans le même ordre
 * que les tentatives de la scène. Si les nombres diffèrent, on ne sait pas qui est qui.
 */
export function identifier(lignes: LigneCout[], tentatives: TentativeVideo[]) {
  const connus = new Set(lignes.map((l) => l.id));
  return lignes.map((l) => {
    if (l.id) return l.id;
    const memes = lignes.filter((x) => !x.id && x.sortie === l.sortie);
    const libres = tentatives.filter((t) => t.tache === l.sortie.replace('video:', 'vid:') && !connus.has(t.id));
    return memes.length === libres.length ? libres[memes.indexOf(l)].id : undefined;
  });
}

/**
 * Coût réel de chaque ligne, promotion déduite, ou `null` s'il reste inconnu. Le total d'une heure se partage selon le prix
 * accepté de chaque vidéo. Il faut que les vidéos de l'app soient exactement celles du relevé : une vidéo faite ailleurs avec
 * ce compte ou un relevé en retard fausserait le partage. L'heure de début peut tomber de part et d'autre d'un changement
 * d'heure, d'où un second essai sur la journée UTC.
 */
export function coutsReels(
  lignes: LigneCout[],
  ids: (string | undefined)[],
  traces: Record<string, TraceDemande>,
  releve: Releve[],
  chemins: Record<MoteurHiggsfield, string>,
): (number | null)[] {
  const demandes = new Map(Object.entries(traces).map(([id, t]) => [id, { ...t }]));
  // Une ancienne trace ignore son prix. La ligne du bilan le donne, et le relevé ne compte que les vidéos réussies.
  lignes.forEach((l, i) => {
    const d = demandes.get(ids[i] ?? '');
    if (d && d.usd === undefined) Object.assign(d, { modele: l.moteur, usd: l.usd, fin: d.fin ?? 'prete' });
  });
  return lignes.map((l, i) => {
    const d = demandes.get(ids[i] ?? '');
    if (!d?.usd || d.fin !== 'prete') return null;
    for (const duree of FENETRES) {
      const fenetre = Math.floor(d.le / duree);
      const voisines = [...demandes.values()].filter(
        (v) => Math.floor(v.le / duree) === fenetre && v.fin !== 'nulle' && (v.modele ?? l.moteur) === l.moteur,
      );
      if (voisines.some((v) => !v.usd || v.fin !== 'prete')) continue;
      const recues = releve.filter((r) => Math.floor(r.debut / duree) === fenetre && r.modele.startsWith(`${chemins[l.moteur].slice(1)}/`));
      const prix = voisines.reduce((t, v) => t + (v.usd ?? 0), 0);
      const paye = recues.reduce((t, r) => t + r.usd, 0);
      // Au-dessus des prix acceptés, ce ne sont pas les mêmes vidéos : un envoi plus cher est refusé avant de partir.
      if (recues.reduce((t, r) => t + r.nombre, 0) === voisines.length && paye <= prix + 0.001)
        return Math.round((paye * d.usd * 10000) / prix) / 10000;
    }
    return null;
  });
}
