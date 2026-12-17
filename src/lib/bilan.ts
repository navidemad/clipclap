interface Demande {
  sortie: string;
  reprise: boolean;
  // Une fermeture en cours d’envoi ne permet pas de mesurer l’attente.
  ms?: number;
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
        (d.ms !== undefined && (!Number.isSafeInteger(d.ms) || d.ms < 0))
      )
        throw invalide;
      return { sortie: d.sortie, reprise: d.reprise, ms: d.ms };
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
    const videos = liste.filter((d) => d.sortie.startsWith('video:')).length;
    const images = liste.length - videos;
    const cout =
      (images && b.image === undefined) || (videos && b.video === undefined) || !liste.length
        ? undefined
        : images * (b.image ?? 0) + videos * (b.video ?? 0);
    return { nombre: liste.length, reprises: liste.filter((d) => d.reprise).length, ms: liste.reduce((t, d) => t + (d.ms ?? 0), 0), cout };
  }
  return {
    ...resume(b.demandes),
    incompletes: b.demandes.filter((d) => d.ms === undefined).length,
    services: [
      { nom: 'Images ChatGPT', ...resume(b.demandes.filter((d) => !d.sortie.startsWith('video:'))) },
      { nom: 'Vidéos Grok', ...resume(b.demandes.filter((d) => d.sortie.startsWith('video:'))) },
    ],
    details: Array.from(groupes, ([sortie, liste]) => ({ sortie, ...resume(liste) })).sort(
      (a, b) => b.reprises - a.reprises || b.ms - a.ms,
    ),
  };
}
const euros = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 4 });
export const montant = (prix?: number) => (prix === undefined ? 'Non estimé' : euros.format(prix));
