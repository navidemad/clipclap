import { untrack } from 'svelte';
import { allerEnTete } from './enTete';
import { toast } from './feedback.svelte';
import type { EtatMontage } from './platform/montage';

/** Un MP4 vient de naître : un rendu suivi à l’écran a livré un nouveau fichier. Un film déjà exporté qu’on rouvre ou un échec n’en est pas un. */
export const mp4Cree = (avant?: EtatMontage, apres?: EtatMontage) =>
  !!avant?.etape &&
  avant.projet === apres?.projet &&
  !apres.etape &&
  !apres.erreur &&
  !!apres.film &&
  apres.film.jeton !== avant.film?.jeton;

/** Le MP4 vient d’être créé sous les yeux du créateur : la suite est de publier. `surExport` est faux partout ailleurs, et devant une fenêtre rien ne bouge. */
export function publierALaFin(rendu: () => EtatMontage | undefined, surExport: () => boolean, ouvrir: () => void) {
  let avant: EtatMontage | undefined;
  $effect(() => {
    const maintenant = rendu();
    untrack(() => {
      if (mp4Cree(avant, maintenant) && surExport() && !document.querySelector('dialog[open]')) {
        ouvrir();
        // Sur le titre, pas sur le bouton : personne n’a demandé d’envoi.
        allerEnTete('#tPublication');
        toast('Ton MP4 est prêt. Regarde-le, puis publie-le.');
      }
      avant = maintenant;
    });
  });
}
