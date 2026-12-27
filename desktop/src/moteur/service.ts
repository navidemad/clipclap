import { join } from 'node:path';
import { Base, raison } from './base.ts';
import { Bibliotheque } from './bibliotheque.ts';
import { type Operation, traiter } from './commandes.ts';
import { type Commande, File, type Travail } from './file.ts';
import { type OperationVeille, traiterVeille, Veille } from './veille.ts';

export type Ordre =
  | { operation: Operation; numero: number }
  | { veille: OperationVeille; numero: number }
  | { action: Commande; numero: number }
  | { termine: Travail; resultat?: string };
export type Message =
  { numero: number; valeur?: unknown; erreur?: string } | { travail: Travail } | { annuler: string } | { journal: string };

const REPRISE = 5000;

// Le moteur reste en marche quand le disque refuse une écriture : il dit pourquoi et réessaie. S'arrêter ferait passer
// des projets intacts pour perdus.
export class Service {
  private dossier: string;
  private emettre: (m: Message) => void;
  private ouvert?: { base: Base; bibliotheque: Bibliotheque; file: File };
  private courant?: Travail;
  private reprise?: NodeJS.Timeout;
  private panne = '';
  // Sans historique, le Radar reste consultable : une base illisible ne bloque ni le moteur ni les films.
  private radar?: Base;
  private veille?: Veille;

  constructor(dossier: string, emettre: (m: Message) => void) {
    this.dossier = dossier;
    this.emettre = emettre;
    try {
      this.radar = new Base(join(dossier, 'radar.sqlite'));
      this.veille = new Veille(this.radar);
    } catch {
      this.radar?.sql.close();
      this.radar = undefined;
    }
    this.avancer();
  }

  private projets() {
    if (this.ouvert) return this.ouvert;
    const base = new Base(join(this.dossier, 'studio.sqlite'));
    try {
      this.ouvert = { base, bibliotheque: new Bibliotheque(base, this.dossier), file: new File(base) };
      return this.ouvert;
    } catch (e) {
      base.sql.close();
      throw e;
    }
  }

  recevoir(o: Ordre) {
    if ('termine' in o) return this.terminer(o.termine, o.resultat);
    const { numero } = o;
    try {
      if ('veille' in o) this.emettre({ numero, valeur: traiterVeille(this.veille, o.veille) });
      else if ('operation' in o) this.emettre({ numero, valeur: traiter(this.projets().bibliotheque, o.operation) });
      else this.commander(o.action, numero);
    } catch (e) {
      this.emettre({ numero, erreur: raison(e, 'veille' in o ? 'Historique du Radar indisponible.' : undefined) });
    }
  }

  private commander(action: Commande, numero: number) {
    const { file } = this.projets();
    this.emettre({ numero, valeur: file.commande(action) });
    if (this.courant && file.lire(this.courant.id)?.etat === 'annulation') {
      this.emettre({ annuler: this.courant.id });
      this.courant = undefined;
    }
    if (!this.courant) this.avancer();
  }

  private terminer(t: Travail, resultat?: string) {
    const { courant } = this;
    if (!courant || courant.id !== t.id || courant.etat !== t.etat) return;
    let suivant: Travail | undefined;
    try {
      suivant = this.projets().file.suite(courant, resultat);
    } catch (e) {
      // La génération est faite et a compté dans le quota : garder son résultat jusqu'à pouvoir l'inscrire.
      return this.reessayer(e, () => this.terminer(t, resultat));
    }
    this.panne = '';
    if (suivant?.etat === 'echec') this.emettre({ annuler: courant.id });
    this.avancer(suivant?.etat === 'envoi' ? suivant : undefined);
  }

  private avancer(suite?: Travail) {
    this.courant = suite;
    if (!suite) {
      try {
        this.courant = this.projets().file.reserver();
      } catch (e) {
        return this.reessayer(e, () => {
          if (!this.courant) this.avancer();
        });
      }
    }
    this.panne = '';
    if (this.courant) this.emettre({ travail: this.courant });
  }

  private reessayer(e: unknown, f: () => void) {
    // Une seule ligne par panne : les essais suivants ne remplissent pas le journal.
    if (this.panne !== String(e)) this.emettre({ journal: e instanceof Error ? String(e.stack) : String(e) });
    this.panne = String(e);
    clearTimeout(this.reprise);
    this.reprise = setTimeout(f, REPRISE);
  }

  fermer() {
    clearTimeout(this.reprise);
    this.ouvert?.bibliotheque.fichiers.annulerTout();
    this.ouvert?.base.sql.close();
    this.radar?.sql.close();
  }
}
