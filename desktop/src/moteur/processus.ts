import { join } from 'node:path';
import { Base } from './base.ts';
import { type Commande, File, type Travail } from './file.ts';

const port = process.parentPort;
const base = new Base(join(process.argv[2], 'studio.sqlite'));
const file = new File(base);
let courant: Travail | undefined;

function avancer(t = file.reserver()) {
  courant = t;
  if (t) port.postMessage({ travail: t });
}

type Ordre = { action: Commande; numero: number } | { fin: true } | { termine: Travail; resultat?: string };
port.on('message', ({ data }: { data: Ordre }) => {
  if ('fin' in data) {
    base.sql.close();
    process.exit(0);
  }
  if ('termine' in data) {
    if (!courant || courant.id !== data.termine.id || courant.etat !== data.termine.etat) return;
    const suivant = file.suite(courant, data.resultat);
    if (suivant?.etat === 'envoi') avancer(suivant);
    else avancer();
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
