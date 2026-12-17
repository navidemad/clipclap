import { join } from 'node:path';
import { Base } from './base.ts';
import { Bibliotheque } from './bibliotheque.ts';
import { type Operation, traiter } from './commandes.ts';
import { type Commande, File, type Travail } from './file.ts';
import { type OperationVeille, traiterVeille, Veille } from './veille.ts';

const port = process.parentPort;
const base = new Base(join(process.argv[2], 'studio.sqlite'));
const bibliotheque = new Bibliotheque(base, process.argv[2]);
const file = new File(base);
let courant: Travail | undefined;
// Sans historique, le Radar reste consultable : une base illisible ne bloque ni le moteur ni les films.
let radar: Base | undefined;
let veille: Veille | undefined;
try {
  radar = new Base(join(process.argv[2], 'radar.sqlite'));
  veille = new Veille(radar);
} catch {
  radar?.sql.close();
  veille = undefined;
}

function avancer(t = file.reserver()) {
  courant = t;
  if (t) port.postMessage({ travail: t });
}

type Ordre =
  | { operation: Operation; numero: number }
  | { veille: OperationVeille; numero: number }
  | { action: Commande; numero: number }
  | { fin: true }
  | { termine: Travail; resultat?: string };
port.on('message', ({ data }: { data: Ordre }) => {
  if ('fin' in data) {
    bibliotheque.fichiers.annulerTout();
    base.sql.close();
    if (veille) radar?.sql.close();
    process.exit(0);
  }
  if ('termine' in data) {
    if (!courant || courant.id !== data.termine.id || courant.etat !== data.termine.etat) return;
    const suivant = file.suite(courant, data.resultat);
    if (suivant?.etat === 'echec') port.postMessage({ annuler: courant.id });
    if (suivant?.etat === 'envoi') avancer(suivant);
    else avancer();
    return;
  }
  if ('veille' in data) {
    try {
      port.postMessage({ numero: data.numero, valeur: traiterVeille(veille, data.veille) });
    } catch (e) {
      port.postMessage({
        numero: data.numero,
        erreur: e instanceof Error && !('code' in e) && e.constructor === Error ? e.message : 'Historique du Radar indisponible.',
      });
    }
    return;
  }
  if ('operation' in data) {
    const { numero, operation } = data;
    try {
      port.postMessage({ numero, valeur: traiter(bibliotheque, operation) });
    } catch (e) {
      // Ne pas remonter de chemin absolu ni un extrait de contenu illisible.
      const erreur =
        e instanceof Error && !('code' in e) && e.constructor === Error
          ? e.message
          : e instanceof Error && 'code' in e && e.code === 'ENOSPC'
            ? 'Espace disque insuffisant. Libère de la place puis réessaie.'
            : 'Accès au projet impossible. Vérifie le disque et recharge le Studio.';
      port.postMessage({ numero, erreur });
    }
    return;
  }
  const { action, numero } = data;
  try {
    const valeur = file.commande(action);
    port.postMessage({ numero, valeur });
    if (courant && file.lire(courant.id)?.etat === 'annulation') {
      port.postMessage({ annuler: courant.id });
      courant = undefined;
    }
    if (!courant) avancer();
  } catch (e) {
    port.postMessage({ numero, erreur: e instanceof Error ? e.message : 'Commande refusée' });
  }
});
port.postMessage({ pret: true });
avancer();
