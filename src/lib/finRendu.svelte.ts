import { untrack } from 'svelte';
import { allerEnTete } from './enTete';
import { toast } from './feedback.svelte';
import { stepOf } from './filmSteps';
import type { EtatMontage } from './platform/montage';
import { production } from './production.svelte';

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

/** Onglet où le travail en est : l’export pendant un rendu, la publication d’un film déjà créé, sinon l’étape de production.
 * Un rendu vu ici garde l’export comme arrivée : sa fin ne déplace pas un créateur parti ailleurs (`publierALaFin` s’en charge). */
export function arriveeFilm(stage: () => number, rendu: () => EtatMontage | undefined) {
  const enRendu = $derived(!!rendu()?.etape || !!production.progress.montage);
  let suivi = $state(false);
  $effect(() => {
    if (enRendu) suivi = true;
  });
  return () => {
    const r = rendu();
    if (stage() !== stepOf('Montage')) return stage();
    if (enRendu) return stepOf('Export');
    if (r?.film && !suivi) return stepOf('Publication sur TikTok');
    return r?.film || r?.erreur ? stepOf('Export') : stage();
  };
}
