// Mise à jour de l'app : version installée, recherche à la demande et redémarrage depuis Réglages.
// Hors de l'app de bureau (aperçu sans pont, tests Chromium), `etat` reste vide et rien ne s'affiche.
import { clock } from './logs/filterLogs';
import type { EtatMiseAJour } from './platform/contrat';
import { cause } from './platform/electron';

/** Phrase du bandeau en haut de l'app, ou `null` quand il n'y a rien à annoncer. */
export function annonceMiseAJour(etat: EtatMiseAJour | undefined): string | null {
  if (etat?.etat === 'prete' || etat?.etat === 'bloquee') return `ClipClap ${etat.version} est disponible.`;
  if (etat?.etat === 'redemarrage') return etat.raison ? `${etat.raison} ClipClap redémarrera dès qu’elle sera finie.` : null;
  return null;
}

/** Ligne d'état sous le numéro de version, dans Réglages. */
export function detailMiseAJour(etat: EtatMiseAJour): string {
  switch (etat.etat) {
    case 'inactive':
      return 'Les mises à jour se font seulement dans l’app installée.';
    case 'attente':
      return 'Le Studio cherche les nouvelles versions au lancement, puis toutes les 30 minutes.';
    case 'recherche':
      return 'Recherche en cours. Une nouvelle version se télécharge en arrière-plan.';
    case 'a-jour':
      return `Tu as la dernière version. Vérifié à ${clock(etat.verifiee)}.`;
    case 'erreur':
      return `Vérification impossible à ${clock(etat.verifiee)}. Vérifie ta connexion internet, puis réessaie.`;
    case 'prete':
      return `ClipClap ${etat.version} est téléchargé. Il s’installe quand tu fermes le Studio, ou tout de suite si tu redémarres.`;
    case 'redemarrage':
      return etat.raison ? `${etat.raison} ClipClap redémarrera dès qu’elle sera finie.` : 'Redémarrage de ClipClap…';
    case 'bloquee':
      return `ClipClap ${etat.version} est disponible. ${etat.message}`;
  }
}

class MiseAJour {
  etat = $state<EtatMiseAJour | undefined>();
  echec = $state('');
  private pont = globalThis.window?.studio?.miseAJour;

  constructor() {
    const pont = this.pont;
    if (!pont) return;
    void pont.etat().then((etat) => {
      this.etat ??= etat;
    });
    pont.ecouter((etat) => {
      this.etat = etat;
    });
  }

  async verifier() {
    this.echec = '';
    try {
      if (this.pont) this.etat = await this.pont.verifier();
    } catch (e) {
      this.echec = cause(e).message;
    }
  }

  async installer() {
    this.echec = '';
    try {
      await this.pont?.installer();
    } catch (e) {
      this.echec = `${cause(e).message}. Ferme le Studio pour installer la mise à jour.`;
    }
  }
}

export const miseAJour = new MiseAJour();
