// État de la mise à jour, montré dans Réglages et dans le bandeau de la page. La recherche tourne au lancement,
// toutes les 30 minutes et à la demande. Une version prête s'installe à la fermeture, ou tout de suite
// quand l'utilisateur redémarre depuis Réglages, une fois les générations en cours finies.
import type { EtatMiseAJour } from '../../src/lib/platform/contrat.ts';
import { attendreLibre, enCours, type Occupation } from './fermeture.ts';

export type Prete = { version: string; chemin: string; nouvelle?: string };
/** Version trouvée et prête à installer, ou version qui ne peut pas remplacer l'app (raison en mots simples). */
export type Trouvee = Prete | { version: string; obstacle: string };

export interface DependancesMaj {
  actuelle: string;
  /** Faux hors de l'app installée : rien n'est cherché ni installé. */
  active: boolean;
  /** Cherche, télécharge et vérifie une nouvelle version ; `null` s'il n'y en a pas. */
  chercher: () => Promise<Trouvee | null>;
  installer: (prete: Prete, relancer: boolean) => void;
  occupation: () => Occupation;
  quitter: () => void;
  journal?: { info(message: string): void; warn(message: string, e?: unknown): void };
  maintenant?: () => number;
  intervalleLibre?: number;
}

type Etat = EtatMiseAJour extends infer E ? (E extends unknown ? Omit<E, 'actuelle'> : never) : never;

export class SuiviMiseAJour {
  private courant: Etat;
  private prete: Prete | null = null;
  private relancer = false;
  private recherche?: Promise<void>;
  private ecouteurs = new Set<(etat: EtatMiseAJour) => void>();

  constructor(private d: DependancesMaj) {
    this.courant = { etat: d.active ? 'attente' : 'inactive' };
  }

  get etat(): EtatMiseAJour {
    return { actuelle: this.d.actuelle, ...this.courant } as EtatMiseAJour;
  }

  ecouter(f: (etat: EtatMiseAJour) => void) {
    this.ecouteurs.add(f);
    return () => this.ecouteurs.delete(f);
  }

  /** Une seule recherche à la fois : un clic pendant la recherche périodique attend la même. */
  verifier(): Promise<void> {
    if (!this.d.active || this.prete) return Promise.resolve();
    this.recherche ??= this.rechercher().finally(() => {
      this.recherche = undefined;
    });
    return this.recherche;
  }

  /** Rend ce qui retarde le redémarrage, ou `null` s'il part tout de suite. */
  installer(): string | null {
    if (!this.prete) throw new Error('Aucune mise à jour prête');
    const raison = enCours(this.d.occupation());
    if (this.relancer) return raison;
    this.relancer = true;
    this.changer({ etat: 'redemarrage', version: this.prete.version, raison });
    // Une génération coûte du quota : elle se termine d'abord, le redémarrage suit tout seul.
    void attendreLibre(this.d.occupation, this.d.intervalleLibre).then(() => this.d.quitter());
    return raison;
  }

  /** Juste avant la sortie de l'app : lance l'installation de la version prête, s'il y en a une. */
  aLaFermeture() {
    if (!this.prete) return;
    this.d.journal?.info(`Installation de la version ${this.prete.version}`);
    this.d.installer(this.prete, this.relancer);
    this.prete = null;
  }

  private async rechercher() {
    const maintenant = this.d.maintenant ?? Date.now;
    this.changer({ etat: 'recherche' });
    try {
      const trouvee = await this.d.chercher();
      if (!trouvee) return this.changer({ etat: 'a-jour', verifiee: maintenant() });
      if ('obstacle' in trouvee) {
        this.d.journal?.warn(`Mise à jour ${trouvee.version} en attente : ${trouvee.obstacle}`);
        return this.changer({ etat: 'bloquee', version: trouvee.version, message: trouvee.obstacle });
      }
      this.prete = trouvee;
      this.d.journal?.info(`Mise à jour ${trouvee.version} prête`);
      this.changer({ etat: 'prete', version: trouvee.version });
    } catch (e) {
      this.d.journal?.warn('Mise à jour impossible pour le moment', e);
      this.changer({ etat: 'erreur', verifiee: maintenant() });
    }
  }

  private changer(etat: Etat) {
    this.courant = etat;
    for (const f of this.ecouteurs) f(this.etat);
  }
}
