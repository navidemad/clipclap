export type Mesure = {
  auteur: string;
  video: string;
  publication: string;
  releve: string;
  vues: number;
  likes: number | null;
  partages: number | null;
  avant?: number;
  depuis?: string;
};
export type Radar = { date: string; profiles: Record<string, string>; rows: Mesure[] };

const compteur = (v: unknown) => Number.isSafeInteger(v) && Number(v) >= 0;
const date = (d: unknown): d is string => typeof d === 'string' && Number.isFinite(Date.parse(d)) && new Date(d).toISOString() === d;
export function verifierRadar(data: Radar) {
  const { date: passage, profiles, rows } = data;
  if (
    !date(passage) ||
    !profiles ||
    typeof profiles !== 'object' ||
    Array.isArray(profiles) ||
    !Object.keys(profiles).length ||
    Object.keys(profiles).length > 100 ||
    Object.entries(profiles).some(([p, l]) => !/^[a-z0-9._]{1,24}$/.test(p) || !['FR', 'ES', 'PT', 'EN'].includes(l)) ||
    !Array.isArray(rows) ||
    rows.length > 300 ||
    new Set(rows.map((x) => x.video)).size !== rows.length ||
    rows.some(
      (x) =>
        typeof x.video !== 'string' ||
        !/^\d{15,22}$/.test(x.video) ||
        typeof x.auteur !== 'string' ||
        !Object.hasOwn(profiles, x.auteur) ||
        !date(x.publication) ||
        !date(x.releve) ||
        x.publication > x.releve ||
        x.releve > passage ||
        !compteur(x.vues) ||
        ![x.likes, x.partages].every((v) => v === null || compteur(v)) ||
        ((x.avant !== undefined || x.depuis !== undefined) && (!compteur(x.avant) || !date(x.depuis) || x.depuis >= x.releve)),
    )
  )
    throw new Error('Relevé invalide');
  return data;
}

export function progression(x: Mesure) {
  if (x.avant === undefined || !x.depuis) return { etat: 'Premier relevé', taux: null };
  const delta = x.vues - x.avant;
  if (delta < 0) return { etat: 'Baisse', taux: null };
  const heures = (Date.parse(x.releve) - Date.parse(x.depuis)) / 3600000;
  return { etat: delta === 0 ? 'Stable' : `+${nombre(delta)}`, taux: delta / heures };
}

export const nombre = (n: number | null) => (n === null ? '—' : Math.round(n).toLocaleString('fr-FR'));
export function classement(rows: Mesure[], tri: string) {
  const score = (m: Mesure) => (tri === 'total' ? m.vues : tri === 'date' ? Date.parse(m.publication) : (progression(m).taux ?? -1));
  return [...rows].sort((a, b) => score(b) - score(a) || b.vues - a.vues);
}
