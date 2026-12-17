<script lang="ts">
import { production } from '@/lib/production.svelte';
import Button from './ui/Button.svelte';
import Dialog from './ui/Dialog.svelte';

let { onview }: { onview: (src: string, video: boolean) => void } = $props();
let review = $state<HTMLDialogElement>();
export function open() {
  review?.showModal();
}
</script>
  <Dialog id="imageReview" bind:element={review} width="gallery" heading="Vérifie les images" aria-labelledby="imageReviewTitle">
    <p class="mb-3 text-sm text-fg-muted">Compare les personnages, les accessoires et le cadrage d’une scène à l’autre. Clique pour agrandir.</p>
    <!-- Le clavier peut faire défiler la galerie avant de choisir une image. -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div class="grid max-h-[58vh] grid-cols-4 gap-3 overflow-y-auto p-1" role="group" tabindex="0" aria-label="Images à valider">
      {#each production.jobs.filter(j=>j.kind==='image' && j.group!=='char') as j (j.id)}
        <button type="button" class="grid content-start gap-1 text-left text-xs hover:text-link" onclick={()=>onview(production.urls[j.out],false)}>
          <img class="aspect-[9/16] w-full rounded-md bg-sunk object-contain" src={production.urls[j.out]} alt="" />
          {j.label}
        </button>
      {/each}
    </div>
    <div class="mt-4 flex justify-end gap-3">
      <Button onclick={()=>review?.close()}>Revenir aux scènes</Button>
      <Button variant="primary" disabled={production.running} onclick={()=>{review?.close();production.approveImages()}}>Tout valider</Button>
    </div>
  </Dialog>
