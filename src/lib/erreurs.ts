import type { CodeErreur } from './platform/contrat';

const CODES: Record<CodeErreur, true> = {
  connexion: true,
  abonnement: true,
  cle: true,
  cle_absente: true,
  quota: true,
  frais: true,
  confidentialite: true,
  delai: true,
  liaison: true,
  panne: true,
};
export const codeConnu = (v: unknown) => (typeof v === 'string' && Object.hasOwn(CODES, v) ? (v as CodeErreur) : undefined);

/** Échec d’un service. La phrase se lit, le code choisit le geste : reformuler l’une ne change jamais l’autre. */
export class ErreurService extends Error {
  constructor(
    message: string,
    readonly code: CodeErreur,
  ) {
    super(message);
  }
}
export const codeDe = (e: unknown): CodeErreur => (e instanceof ErreurService ? e.code : 'panne');

/** Cause d’une tâche en échec. Une sauvegarde restaurée peut contenir n’importe quel code : un inconnu est ignoré. Seuls les films enregistrés avant les codes se trient encore par leur phrase. */
export const codeTache = (s: { err?: string; code?: CodeErreur }) => codeConnu(s.code) ?? codeAncien(s.err ?? '');

// Figé : une nouvelle erreur reçoit son code à la source, jamais une expression de plus ici.
function codeAncien(err: string): CodeErreur {
  // La liaison ajoutait ce conseil à des erreurs sans rapport avec le compte.
  const cause = err.replace(/\. Vérifie le compte et son quota dans (?:Dépannage|(?:Réglages → )?Comptes)\.$/i, '');
  if (/Higgsfield/.test(cause)) return /clé|crédit|n’est pas ouvert/i.test(cause) ? 'cle' : 'panne';
  if (
    /déconnect|connexion requise|connexion par abonnement|authentifi|compte (?:ACP )?incertain|reconnecte|connecte (?:Grok|Codex|Claude)/i.test(
      cause,
    )
  )
    return 'connexion';
  if (/délai dépassé|non reçue après/i.test(cause)) return 'delai';
  if (/dépassement payant/i.test(cause)) return 'frais';
  if (/quota|crédit|limite atteinte/i.test(cause)) return 'quota';
  if (/rétention|privacy/i.test(cause)) return 'confidentialite';
  return /compte|liaison|connexion|connecté|abonnement|installation/i.test(cause) ? 'liaison' : 'panne';
}
