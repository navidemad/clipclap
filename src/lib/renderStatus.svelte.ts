import type { EtatMontage } from './platform/montage';
import { production } from './production.svelte';

export function renderStatus() {
  const montage = window.studio?.montage;
  let rendu = $state<EtatMontage>();
  $effect(() => {
    const id = production.pkg?.id;
    if (!id || !montage) return;
    let init = true;
    const retirer = montage.ecouter((e) => {
      if (e.projet === id) {
        init = false;
        rendu = e;
      }
    });
    void montage
      .etat(id)
      .then((e) => {
        if (init) rendu = e;
      })
      .catch((e) => production.report(e));
    return () => {
      init = false;
      retirer();
    };
  });
  return () => rendu;
}
