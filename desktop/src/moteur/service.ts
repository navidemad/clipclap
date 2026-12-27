import { join } from 'node:path';
import { ABIMEE, ABSENTE, Base, raison } from './base.ts';
import { Bibliotheque } from './bibliotheque.ts';
import { type Operation, traiter } from './commandes.ts';
import { type Commande, File, type Travail } from './file.ts';
import { controler, Secours } from './secours.ts';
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
  private courants = new Map<string, Travail>();
  private reprises = new Map<string, NodeJS.Timeout>();
  private panne = '';
  private echecsCache = 0;
  private secours: Secours;
  /** Fichier abîmé ou disparu : seule une copie peut rouvrir les projets. */
  private perdue = false;
  // Sans historique, le Radar reste consultable : une base illisible ne bloque ni le moteur ni les films.
  private radar?: Base;
  private veille?: Veille;

  constructor(dossier: string, emettre: (m: Message) => void) {
    this.dossier = dossier;
    this.emettre = emettre;
    this.secours = new Secours(dossier);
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
    let base: Base | undefined;
    try {
      base = new Base(join(this.dossier, 'studio.sqlite'));
      controler(base);
      this.ouvert = { base, bibliotheque: new Bibliotheque(base, this.dossier), file: new File(base) };
      this.perdue = false;
    } catch (e) {
      base?.sql.close();
      this.perdue = [ABIMEE, ABSENTE].includes(raison(e));
      throw e;
    }
    this.copier();
    return this.ouvert;
  }

  // Une copie manquée ne doit empêcher ni d'ouvrir ni d'enregistrer un film.
  private copier() {
    if (!this.ouvert?.bibliotheque.active()) return;
    try {
      this.secours.tenir(this.ouvert.base);
    } catch (e) {
      this.emettre({ journal: `Copie de secours impossible. ${e}` });
    }
  }

  private operer(operation: Operation) {
    const { nom } = operation;
    if (nom !== 'secours' && nom !== 'restaurer') {
      const valeur = traiter(this.projets().bibliotheque, operation);
      if (nom === 'valider') this.copier();
      return valeur;
    }
    try {
      this.projets();
    } catch (e) {
      if (!this.perdue) throw e;
      if (nom === 'secours') return this.secours.disponible();
      this.secours.restaurer();
      this.avancer();
      // Dire maintenant si la copie ne s'ouvre pas, plutôt que d'annoncer une restauration.
      this.projets();
      return;
    }
    if (nom === 'secours') return null;
    throw new Error('Tes projets s’ouvrent déjà. Aucune copie n’a été restaurée.');
  }

  recevoir(o: Ordre) {
    if ('termine' in o) return this.terminer(o.termine, o.resultat);
    const { numero } = o;
    try {
      if ('veille' in o) this.emettre({ numero, valeur: traiterVeille(this.veille, o.veille) });
      else if ('operation' in o) this.emettre({ numero, valeur: this.operer(o.operation) });
      else this.commander(o.action, numero);
    } catch (e) {
      if ('veille' in o && o.veille.nom.startsWith('garder')) {
        // Aucun texte de vidéo, identifiant ni message du fournisseur dans le journal.
        this.echecsCache++;
        if (this.echecsCache === 1 || this.echecsCache % 10 === 0)
          this.emettre({ journal: `Radar : ${this.echecsCache} échec(s) d’enregistrement du cache.` });
      }
      this.emettre({ numero, erreur: raison(e, 'veille' in o ? 'Historique du Radar indisponible.' : undefined) });
    }
  }

  private commander(action: Commande, numero: number) {
    const { file } = this.projets();
    const id = action.type === 'annuler' ? action.id : action.type === 'ajouter' ? action.remplacer : undefined;
    const { valeur, annuler } = file.commande(action, id);
    this.emettre({ numero, valeur });
    if (annuler && id && this.courants.delete(id)) this.emettre({ annuler: id });
    if (action.type !== 'relire') this.avancer();
  }

  private terminer(t: Travail, resultat?: string) {
    const courant = this.courants.get(t.id);
    if (!courant || courant.etat !== t.etat) return;
    let suivant: Travail | undefined;
    try {
      suivant = this.projets().file.suite(courant, resultat);
    } catch (e) {
      // Chaque résultat attend sa propre écriture, même quand les deux arrivent sur un disque plein.
      return this.reessayer(e, () => this.terminer(t, resultat), t.id);
    }
    this.panne = '';
    this.courants.delete(t.id);
    if (suivant?.etat === 'echec') this.emettre({ annuler: courant.id });
    this.avancer(suivant?.etat === 'envoi' ? suivant : undefined);
  }

  private avancer(suite?: Travail) {
    // Seule une image du même lot peut occuper la deuxième place. Les vérifications et les vidéos attendent.
    let travail = suite;
    if (!travail) {
      const [autre] = this.courants.values();
      if (autre && (this.courants.size >= 2 || autre.etat !== 'envoi' || !autre.revision.startsWith('acp:duo:'))) return;
      try {
        travail = this.projets().file.reserver(autre?.projet);
      } catch (e) {
        return this.reessayer(e, () => this.avancer());
      }
    }
    this.panne = '';
    if (travail) {
      this.courants.set(travail.id, travail);
      this.emettre({ travail });
    }
  }

  private reessayer(e: unknown, f: () => void, id = '') {
    // Une seule ligne par panne : les essais suivants ne remplissent pas le journal.
    const message = raison(e);
    if (this.panne !== message) this.emettre({ journal: message });
    this.panne = message;
    clearTimeout(this.reprises.get(id));
    // Un fichier perdu ne revient pas tout seul : attendre le choix du créateur.
    if (this.perdue) return;
    this.reprises.set(
      id,
      setTimeout(() => {
        this.reprises.delete(id);
        f();
      }, REPRISE),
    );
  }

  fermer() {
    for (const timer of this.reprises.values()) clearTimeout(timer);
    this.ouvert?.bibliotheque.fichiers.annulerTout();
    this.ouvert?.base.sql.close();
    this.radar?.sql.close();
  }
}
