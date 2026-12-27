import type { LigneCout, MoteurHiggsfield } from './platform/contrat.ts';
import { estHiggsfield, type Site, siteName } from './tabs.ts';

interface Demande {
  sortie: string;
  reprise: boolean;
  // Une fermeture en cours d’envoi ne permet pas de mesurer l’attente.
  ms?: number;
  /** Vidéo payée chez Higgsfield : prix accepté en dollars, hors promotion, à part des tarifs saisis en euros. */
  moteur?: MoteurHiggsfield;
  usd?: number;
  /** Coût réel relevé après coup chez Higgsfield, promotion déduite. */
  reel?: number;
  /** Demande envoyée, pour retrouver son coût. Elle ne sort pas de cet ordinateur : une sauvegarde l'oublie. */
  id?: string;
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
        !/^(?:mini(?::[23])?|char:.*|(?:scene|video):\d+)$/.test(d.sortie) ||
        typeof d.reprise !== 'boolean' ||
        (d.ms !== undefined && (!Number.isSafeInteger(d.ms) || d.ms < 0)) ||
        (d.moteur !== undefined && !estHiggsfield(d.moteur)) ||
        !tarifValide(d.usd) ||
        !tarifValide(d.reel)
      )
        throw invalide;
      return {
        sortie: d.sortie,
        reprise: d.reprise,
        ms: d.ms,
        ...(d.moteur && { moteur: d.moteur, usd: d.usd, ...(d.reel !== undefined && { reel: d.reel }) }),
      };
    }),
  };
}

// Mesures d’une vraie production (décembre 2026), en attendant celles du film.
const PREMIERES_MESURES: Partial<Record<Site, number>> = { gpt: 60_000, wan: 240_000 };
/** Durées des demandes de ce service dont le fichier est arrivé dans ce film, en ms, de la plus courte à la plus longue. */
function dureesRecues(b: Bilan | undefined, service: Site, recu: (sortie: string) => boolean) {
  // Seule la dernière demande d’un fichier reçu a abouti : un refus immédiat raccourcirait l’estimation.
  const dernieres = new Map((b?.demandes ?? []).map((d) => [d.sortie, d]));
  return [...dernieres.values()]
    .filter((d) => d.ms && recu(d.sortie) && (d.sortie.startsWith('video:') ? (d.moteur ?? 'grok') : 'gpt') === service)
    .map((d) => d.ms ?? 0)
    .sort((x, y) => x - y);
}
/** Durée habituelle d’une demande, en ms : la médiane des fichiers reçus dans ce film pour ce service. */
export function dureeHabituelle(b: Bilan | undefined, service: Site, recu: (sortie: string) => boolean) {
  const durees = dureesRecues(b, service, recu);
  return durees[Math.floor(durees.length / 2)] ?? PREMIERES_MESURES[service];
}

/**
 * Temps laissé à une demande avant de la dire en retard, en minutes : trois fois la plus longue déjà reçue dans ce film.
 * Un délai trop court ferait croire à un échec et pousserait à repayer. Il ne descend donc jamais sous sa valeur de départ,
 * même avec un service rapide. Une demande arrivée après le délai compte aussi : les suivantes attendent plus longtemps.
 */
export function delaiMinutes(b: Bilan | undefined, service: Site, recu: (sortie: string) => boolean) {
  const [depart, plafond] = service === 'gpt' ? [8, 30] : [15, 60];
  const plusLongue = dureesRecues(b, service, recu).at(-1) ?? 0;
  return Math.min(plafond, Math.max(depart, Math.ceil((plusLongue * 3) / 60_000)));
}

/** Vidéos Higgsfield dont seul le prix accepté est connu. Une vidéo non facturée vaut déjà zéro. */
const sansCoutReel = (d: Demande) => !!d.moteur && !!d.usd && d.reel === undefined;
/** Ce qu'il faut demander à Higgsfield, avec la place de chaque ligne dans le bilan. */
export function coutsAChercher(b?: Bilan) {
  return (b?.demandes ?? []).flatMap((d, place) =>
    sansCoutReel(d) ? [{ place, ligne: { ...(d.id && { id: d.id }), sortie: d.sortie, moteur: d.moteur, usd: d.usd } as LigneCout }] : [],
  );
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
    const usd = payees.length ? payees.reduce((t, d) => t + (d.reel ?? d.usd ?? 0), 0) : undefined;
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
      /** Le total contient un prix hors promotion : la dépense réelle peut être plus basse. */
      auPlus: liste.some(sansCoutReel),
    };
  }
  return {
    ...resume(b.demandes),
    remise: b.demandes.reduce((t, d) => t + (d.reel === undefined ? 0 : (d.usd ?? 0) - d.reel), 0),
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
export function montant({ cout, usd, auPlus }: { cout?: number; usd?: number; auPlus?: boolean }) {
  if (usd === undefined) return cout === undefined ? 'Non estimé' : euros.format(cout);
  const higgsfield = prixDollars(usd) + (auPlus ? ' au plus' : '');
  return cout === undefined ? higgsfield : `${euros.format(cout)} + ${higgsfield}`;
}

/**
 * Coût d’un film en quelques mots, pour la liste des projets et la file de production. Une demande passée par un abonnement
 * n’est pas gratuite : sans tarif saisi, elle se nomme au lieu de disparaître du montant. Vide avant la première demande suivie.
 */
export function coutFilm(b?: Bilan) {
  if (!b?.demandes.length) return '';
  const total = bilanFilm(b);
  const { cout, usd } = total;
  const abonnements = cout === undefined && b.demandes.some((d) => !d.moteur);
  if (usd === undefined && abonnements) return 'Abonnements';
  return montant(total) + (abonnements ? ' + abonnements' : '');
}
