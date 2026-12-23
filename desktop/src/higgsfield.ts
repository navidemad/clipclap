import type { EtatHiggsfield } from '../../src/lib/platform/contrat.ts';
import type { Stockage } from './stockage.ts';

export const API_HIGGSFIELD = 'https://api.higgsfield.ai';
const ACCES = 'accesHiggsfield';
type Coffre = Pick<typeof import('electron').safeStorage, 'encryptStringAsync' | 'decryptStringAsync'>;

// Les messages d'Higgsfield ne remontent jamais à la page : ils peuvent changer, et l'utilisateur a besoin d'un remède.
function refus(statut: number) {
  if (statut === 401) return 'Higgsfield refuse cette clé. Vérifie l’identifiant et le secret dans la console Higgsfield.';
  if (statut === 403) return 'Higgsfield bloque cette clé. Vérifie dans la console qu’elle est active et que ton compte a du crédit.';
  if (statut === 404 || statut === 423) return 'Magi 2 n’est pas ouvert à ce compte Higgsfield. Vérifie le modèle dans la console.';
  if (statut === 429) return 'Higgsfield reçoit trop de demandes. Réessaie dans une minute.';
  if (statut >= 500) return 'Higgsfield est indisponible. Réessaie dans quelques minutes.';
  return 'Higgsfield a refusé la vérification. Mets ClipClap à jour, puis réessaie.';
}

// La clé appartient à l'utilisateur et reste sur ce poste. Elle est absente des préférences exportables,
// des clés lisibles par la page et du journal. Seule la coquille contacte Higgsfield.
export class Higgsfield {
  private stockage: Stockage;
  private coffre: Coffre;
  private api: string;
  constructor(stockage: Stockage, coffre: Coffre, api = API_HIGGSFIELD) {
    this.stockage = stockage;
    this.coffre = coffre;
    this.api = api;
  }

  etat(): EtatHiggsfield {
    return { cle: typeof this.stockage.lire(ACCES)[ACCES] === 'string' };
  }

  // Une clé refusée ne remplace jamais celle qui fonctionne.
  async enregistrer(id: unknown, secret: unknown) {
    // Un en-tête HTTP n'accepte que l'ASCII visible, et « : » sépare les deux parties.
    for (const partie of [id, secret])
      if (typeof partie !== 'string' || partie.length > 512 || !/^[!-9;-~]+$/.test(partie))
        throw new Error('Colle l’identifiant et le secret de la clé, sans espace.');
    const cle = `${id}:${secret}`;
    await this.estimer(6, cle);
    let chiffree: Buffer;
    try {
      chiffree = await this.coffre.encryptStringAsync(cle);
    } catch {
      throw new Error('Ton ordinateur n’a pas pu protéger la clé. Déverrouille ta session, puis réessaie.');
    }
    await this.stockage.ecrire({ [ACCES]: chiffree.toString('base64') });
  }

  oublier() {
    return this.stockage.retirer(ACCES);
  }

  /** Prix en dollars d'une vidéo de cette durée. L'estimation ne crée rien et ne coûte rien. */
  async estimer(duree: unknown, cle?: string) {
    if (!Number.isInteger(duree) || (duree as number) < 4 || (duree as number) > 30)
      throw new Error('Choisis une durée de 4 à 30 secondes pour Magi 2.');
    const acces = cle ?? (await this.lireCle());
    // Le mode texte a le même prix à la seconde et n'exige aucune image en ligne.
    const { usd } = (await this.appeler(acces, '/estimate/sand/magi-2/text-to-video', {
      prompt: 'Estimation',
      duration: duree,
      resolution: '1080p',
      aspect_ratio: '9:16',
      generate_audio: true,
    })) as { usd?: unknown };
    const prix = typeof usd === 'string' && /^\d+(\.\d+)?$/.test(usd) ? Number(usd) : Number.NaN;
    if (!Number.isFinite(prix)) throw new Error('Prix Higgsfield illisible. Mets ClipClap à jour, puis réessaie.');
    return prix;
  }

  private async lireCle() {
    const chiffree = this.stockage.lire(ACCES)[ACCES];
    if (typeof chiffree !== 'string') throw new Error('Ajoute ta clé Higgsfield dans Réglages → Comptes.');
    try {
      const { result, shouldReEncrypt } = await this.coffre.decryptStringAsync(Buffer.from(chiffree, 'base64'));
      if (shouldReEncrypt) await this.stockage.ecrire({ [ACCES]: (await this.coffre.encryptStringAsync(result)).toString('base64') });
      return result;
    } catch {
      throw new Error('Clé Higgsfield illisible sur cet ordinateur. Colle-la de nouveau dans Réglages → Comptes.');
    }
  }

  private async appeler(cle: string, chemin: string, corps: unknown) {
    let res: Response;
    try {
      // Une redirection enverrait la clé à un autre serveur.
      res = await fetch(this.api + chemin, {
        method: 'POST',
        headers: { authorization: `Key ${cle}`, 'content-type': 'application/json' },
        body: JSON.stringify(corps),
        redirect: 'error',
        signal: AbortSignal.timeout(20000),
      });
    } catch {
      throw new Error('Higgsfield ne répond pas. Vérifie ta connexion Internet, puis réessaie.');
    }
    if (!res.ok) throw new Error(refus(res.status));
    return res.json().catch(() => ({}));
  }
}
