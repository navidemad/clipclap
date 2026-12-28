<script lang="ts">
import type { MoteurPayant } from '@/lib/platform/contrat';
import { fournisseur } from '@/lib/tabs';

// Sous le prix d’un lot : ce que le montant couvre, et ce qui quitte l’ordinateur.
let { moteur }: { moteur: MoteurPayant } = $props();
const chez = $derived(fournisseur(moteur));
</script>

<details class="text-xs text-fg-muted">
  <summary class="w-fit cursor-pointer text-link">Ce qui est facturé et envoyé</summary>
  <ul class="mt-1 grid list-disc gap-1 pl-5">
    {#if moteur === 'seedance'}
      <li>Le montant est un maximum, pris sur les crédits de ton compte Dreamina.</li>
      <li>Dreamina ne dit pas s’il rend les crédits d’une vidéo en échec.</li>
    {:else}
      <li>Le montant est un maximum : une promotion en cours n’est pas déduite.</li>
      <li>Une vidéo en échec ou refusée n’est pas facturée.</li>
    {/if}
    <li>Si le prix augmente avant l’envoi, ClipClap s’arrête.</li>
    <li>Les images de ces scènes, les planches et les consignes partent chez {chez}.</li>
  </ul>
</details>
