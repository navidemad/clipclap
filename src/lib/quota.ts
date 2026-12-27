/** Une limite d’abonnement : ce qu’il en reste, sur quelle durée et quand elle se renouvelle. */
export type Mesure = { reste: number; heures?: number; fin?: number };

/** Relevé envoyé par la liaison. Une mesure illisible est écartée : l’afficher à 0 ou à 100 % serait faux. */
export function lireQuota(valeur: unknown): Mesure[] | undefined {
  if (!Array.isArray(valeur)) return undefined;
  const mesures = valeur.flatMap((m): Mesure[] => {
    const utilise: unknown = m?.utilise;
    if (typeof utilise !== 'number' || !(utilise >= 0 && utilise <= 100)) return [];
    const fin = typeof m.fin === 'string' ? Date.parse(m.fin) : Number.NaN;
    return [
      {
        reste: 100 - utilise,
        ...(typeof m.heures === 'number' && m.heures > 0 && { heures: m.heures }),
        ...(!Number.isNaN(fin) && { fin }),
      },
    ];
  });
  return mesures.length ? mesures : undefined;
}

const SEMAINE = 7 * 24;
export function periode(heures?: number) {
  if (heures === SEMAINE) return 'Semaine';
  if (!heures) return 'Période en cours';
  return heures % 24 ? `${heures} heures` : `${heures / 24} jour${heures > 24 ? 's' : ''}`;
}

/** Arrondi vers le bas : annoncer plus que ce qui reste ferait lancer une génération de trop. */
export const resteEcrit = ({ reste }: Mesure) => (reste > 0 && reste < 1 ? 'Il reste moins de 1 %' : `Il reste ${Math.floor(reste)} %`);
export const presqueVide = ({ reste }: Mesure) => reste <= 10;

const jour = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
const heure = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' });
export const renouvellement = (fin: number) => `se renouvelle le ${jour.format(fin)} à ${heure.format(fin)}`;
