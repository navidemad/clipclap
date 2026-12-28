import type { LigneCout, MoteurPayant, SuiviWan } from './platform/contrat.ts';
import { estHiggsfield, estPayant, type Site } from './tabs.ts';

interface Demande {
  sortie: string;
  reprise: boolean;
  // Une fermeture en cours d’envoi ne permet pas de mesurer l’attente.
  ms?: number;
  /** Diagnostic local par tentative. lireBilan l’écarte des sauvegardes comme l’identifiant. */
  tempsWan?: {
    preparationMs?: number;
    acceptationMs?: number;
    suivi?: SuiviWan;
    recuperation?: SuiviWan;
    enregistrementMs?: number;
    totalMs?: number;
  };
  /** Vidéo payée à l’unité. */
  moteur?: MoteurPayant;
  /** Chez Higgsfield : prix accepté en dollars, hors promotion. */
  usd?: number;
  /** Chez Dreamina : plafond imposé au paiement, en crédits. Le débit réel n’est donné nulle part. */
  credits?: number;
  /** Coût réel relevé après coup chez Higgsfield, promotion déduite. */
  reel?: number;
  /** Demande envoyée, pour retrouver son coût. Elle ne sort pas de cet ordinateur : une sauvegarde l'oublie. */
  id?: string;
}
export interface Bilan {
  demandes: Demande[];
  /** Anciens tarifs saisis en euros. Plus aucun écran ne les change : gardés avec le film, sans effet sur son coût. */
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
        (d.moteur !== undefined && !estPayant(d.moteur)) ||
        !tarifValide(d.usd) ||
        !tarifValide(d.credits) ||
        !tarifValide(d.reel)
      )
        throw invalide;
      return {
        sortie: d.sortie,
        reprise: d.reprise,
        ms: d.ms,
        ...(d.moteur === 'seedance'
          ? { moteur: d.moteur, credits: d.credits }
          : d.moteur && { moteur: d.moteur, usd: d.usd, ...(d.reel !== undefined && { reel: d.reel }) }),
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
/** Médiane des durées de ce service déjà mesurées dans ce film, en ms. Rien avant le premier fichier reçu. */
export function dureeMesuree(b: Bilan | undefined, service: Site, recu: (sortie: string) => boolean): number | undefined {
  const durees = dureesRecues(b, service, recu);
  return durees[Math.floor(durees.length / 2)];
}
/** Durée habituelle d’une demande, en ms : celle de ce film, sinon une première mesure faite ailleurs. */
export const dureeHabituelle = (b: Bilan | undefined, service: Site, recu: (sortie: string) => boolean) =>
  dureeMesuree(b, service, recu) ?? PREMIERES_MESURES[service];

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
const sansCoutReel = (d: Demande) => estHiggsfield(d.moteur) && !!d.usd && d.reel === undefined;
/** Ce qu'il faut demander à Higgsfield, avec la place de chaque ligne dans le bilan. */
export function coutsAChercher(b?: Bilan) {
  return (b?.demandes ?? []).flatMap((d, place) =>
    sansCoutReel(d) ? [{ place, ligne: { ...(d.id && { id: d.id }), sortie: d.sortie, moteur: d.moteur, usd: d.usd } as LigneCout }] : [],
  );
}

/** Dépense en dollars chez Higgsfield et en crédits chez Dreamina, jamais convertis. Une image ChatGPT ou une vidéo Grok passe par un abonnement : elle n'a pas de prix. */
export function bilanFilm(b: Bilan = { demandes: [] }) {
  const payees = b.demandes.filter((d) => estHiggsfield(d.moteur));
  const enCredits = b.demandes.filter((d) => d.moteur === 'seedance');
  return {
    usd: payees.length ? payees.reduce((t, d) => t + (d.reel ?? d.usd ?? 0), 0) : undefined,
    credits: enCredits.length ? enCredits.reduce((t, d) => t + (d.credits ?? 0), 0) : undefined,
    abonnements: payees.length + enCredits.length < b.demandes.length,
    /** Le total contient un prix hors promotion : la dépense réelle peut être plus basse. */
    auPlus: payees.some(sansCoutReel),
    remise: payees.reduce((t, d) => t + (d.reel === undefined ? 0 : (d.usd ?? 0) - d.reel), 0),
  };
}
const dollars = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'USD' });
export const prixDollars = (usd: number) => dollars.format(usd);
const nombre = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
export const prixCredits = (credits: number) => `${nombre.format(credits)} crédit${credits < 2 ? '' : 's'}`;
/** Un montant dans la monnaie de son moteur. */
export const prixAffiche = (moteur: MoteurPayant, montant: number) => (moteur === 'seedance' ? prixCredits(montant) : prixDollars(montant));

/**
 * Coût d’un film en quelques mots, pour la liste des projets et la file de production. Une demande passée par un abonnement
 * n’est pas gratuite : elle se nomme au lieu de disparaître du montant. Vide avant la première demande suivie.
 */
export function coutFilm(b?: Bilan) {
  if (!b?.demandes.length) return '';
  const { usd, credits, abonnements, auPlus } = bilanFilm(b);
  const montants = [
    usd !== undefined && prixDollars(usd) + (auPlus ? ' au plus' : ''),
    // Les crédits enregistrés sont le plafond imposé au paiement.
    credits !== undefined && prixCredits(credits) + (credits ? ' au plus' : ''),
  ].filter((m) => m !== false);
  if (!montants.length) return 'Abonnements';
  return [...montants, ...(abonnements ? ['abonnements'] : [])].join(' + ');
}
