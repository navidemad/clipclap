<script lang="ts">
import { bilanFilm, coutFilm, prixDollars } from '@/lib/bilan';
import { production } from '@/lib/production.svelte';
import { hint } from './ui';

const bilan = $derived(bilanFilm(production.state.bilan));
const cout = $derived(coutFilm(production.state.bilan));
// Le film n’est relu qu’à la réception d’un fichier : jusque-là, le prix accepté vient de l’ordre lancé.
const accepte = $derived(production.lot?.prix);
const envoi = $derived(production.lot?.ids.length ?? 0);
</script>

<section aria-label="Coût du film" class="grid content-start gap-1 text-sm tabular-nums" aria-live="polite">
  {#if accepte !== undefined}
    <div class="flex justify-between gap-3"><span>Prix accepté pour {envoi > 1 ? `ces ${envoi} vidéos` : 'cette vidéo'}</span><strong>{accepte}</strong></div>
  {/if}
  {#if cout}
    <div class="flex justify-between gap-3"><span>Coût du film</span><strong>{cout}</strong></div>
    {#if bilan.remise > 0.005}<div class="flex justify-between gap-3"><span>Promotions Higgsfield déduites</span><strong>{prixDollars(bilan.remise)}</strong></div>{/if}
    {#if bilan.auPlus}<p class={hint}>« Au plus » : une promotion a pu baisser ce montant. ClipClap cherche le coût réel pendant quelques jours.</p>{/if}
    {#if bilan.credits}<p class={hint}>Les crédits sont le maximum que tu as accepté. Le montant réel se lit sur Dreamina.</p>{/if}
  {:else if accepte === undefined}
    <p class={hint}>Le coût s’affichera après la première image ou vidéo générée.</p>
  {/if}
</section>
