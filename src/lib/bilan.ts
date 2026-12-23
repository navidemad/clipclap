import type { MoteurHiggsfield } from './platform/contrat';
import { estHiggsfield, siteName } from './tabs';

interface Demande {
  sortie: string;
  reprise: boolean;
  // Une fermeture en cours d’envoi ne permet pas de mesurer l’attente.
  ms?: number;
  /** Vidéo payée chez Higgsfield : prix réel en dollars, à part des tarifs saisis en euros. */
  moteur?: MoteurHiggsfield;
  usd?: number;
}
export interface Bilan {
  demandes: Demande[];
  image?: number;
  video?: number;
}

export const tarifValide = (prix: unknown) =>
  prix === undefined || (typeof prix === 'number' && Number.isFinite(prix) && prix >= 0 && prix <= 1_000_000);
export function lireBilan(value: unknown): Bilan {
  const b = value as Bilan;
  const invalide = new Error('Bilan du film invalide. Vérifie la sauvegarde.');
  if (!Array.isArray(b?.demandes) || !tarifValide(b.image) || !tarifValide(b.video)) throw invalide;
  return {
    image: b.image,
    video: b.video,
    demandes: b.demandes.map((d) => {
      if (
        typeof d?.sortie !== 'string' ||
        !/^(?:mini|char:.*|(?:scene|video):\d+)$/.test(d.sortie) ||
        typeof d.reprise !== 'boolean' ||
        (d.ms !== undefined && (!Number.isSafeInteger(d.ms) || d.ms < 0)) ||
        (d.moteur !== undefined && !estHiggsfield(d.moteur)) ||
        !tarifValide(d.usd)
      )
        throw invalide;
      return { sortie: d.sortie, reprise: d.reprise, ms: d.ms, ...(d.moteur && { moteur: d.moteur, usd: d.usd }) };
    }),
  };
}

export function bilanFilm(b: Bilan = { demandes: [] }) {
  const groupes = new Map<string, Demande[]>();
  for (const d of b.demandes) {
    const groupe = groupes.get(d.sortie) ?? [];
    groupe.push(d);
    groupes.set(d.sortie, groupe);
  }
  function resume(liste: Demande[]) {
    const payees = liste.filter((d) => d.moteur);
    const videos = liste.filter((d) => d.sortie.startsWith('video:')).length - payees.length;
    const images = liste.length - videos - payees.length;
    // Deux monnaies ne s'additionnent pas : le tarif estimé en euros et la facture Higgsfield restent séparés.
    const usd = payees.length ? payees.reduce((t, d) => t + (d.usd ?? 0), 0) : undefined;
    const cout =
      (images && b.image === undefined) || (videos && b.video === undefined) || !(images + videos)
        ? undefined
        : images * (b.image ?? 0) + videos * (b.video ?? 0);
    return {
      nombre: liste.length,
      reprises: liste.filter((d) => d.reprise).length,
      ms: liste.reduce((t, d) => t + (d.ms ?? 0), 0),
      cout,
      usd,
    };
  }
  return {
    ...resume(b.demandes),
    incompletes: b.demandes.filter((d) => d.ms === undefined).length,
    services: [
      { nom: 'Images ChatGPT', ...resume(b.demandes.filter((d) => !d.sortie.startsWith('video:'))) },
      { nom: 'Vidéos Grok', ...resume(b.demandes.filter((d) => d.sortie.startsWith('video:') && !d.moteur)) },
      ...(['wan', 'magi'] as const)
        .map((m) => ({ nom: `Vidéos ${siteName(m)}`, ...resume(b.demandes.filter((d) => d.moteur === m)) }))
        .filter((s) => s.nombre),
    ],
    details: Array.from(groupes, ([sortie, liste]) => ({ sortie, ...resume(liste) })).sort(
      (a, b) => b.reprises - a.reprises || b.ms - a.ms,
    ),
  };
}
const euros = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 4 });
const dollars = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'USD' });
export const prixDollars = (usd: number) => dollars.format(usd);
export const montant = (prix?: number, usd?: number) =>
  usd === undefined
    ? prix === undefined
      ? 'Non estimé'
      : euros.format(prix)
    : prix === undefined
      ? prixDollars(usd)
      : `${euros.format(prix)} + ${prixDollars(usd)}`;
