import type { Demande, Evenement, Pont } from '../../src/lib/platform/contrat.ts';
import { cause } from '../../src/lib/platform/electron.ts';

interface Transport {
  ouvrir(rappel: (e: Evenement) => void): Promise<string>;
  poster(id: string, message: Demande): Promise<void>;
  fermer(id: string): Promise<void>;
}

// Le preload garde les identifiants. Annuler pendant l'ouverture ne commande jamais une image.
export function liaison(transport: Transport): Pont['liaison'] {
  return {
    demander(message, rappel) {
      let actif = true;
      let id: string | undefined;
      const fermer = () => {
        actif = false;
        if (!id) return;
        void transport.fermer(id).catch(() => {});
        id = undefined;
      };
      const recevoir = (e: Evenement) => {
        if (!actif) return;
        if ('fin' in e) fermer();
        rappel(e);
      };
      void transport
        .ouvrir(recevoir)
        .then((ouvert) => {
          id = ouvert;
          if (!actif) return fermer();
          return transport.poster(ouvert, message);
        })
        .catch((e) => recevoir({ fin: true, erreur: cause(e).message }));
      return fermer;
    },
  };
}
