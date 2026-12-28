<script lang="ts">
import Check from '@lucide/svelte/icons/check';
import { production } from '@/lib/production.svelte';
import { lesImages } from '@/lib/visuels';
import ImageGallery from './ImageGallery.svelte';
import Button from './ui/Button.svelte';
import Dialog from './ui/Dialog.svelte';

let { onview }: { onview: (src: string, video: boolean, imageKey?: string) => void } = $props();
let review = $state<HTMLDialogElement>();
export function open() {
  review?.showModal();
}
</script>
  <Dialog id="imageReview" bind:element={review} width="gallery" heading="Vérifie les images" aria-labelledby="imageReviewTitle">
    <ImageGallery compact {onview}/>
    <div class="mt-4 flex justify-end gap-3">
      <Button onclick={()=>review?.close()}>Fermer la revue</Button>
      <Button variant="primary" disabled={production.running} onclick={()=>{review?.close();production.approveImages()}}><Check size={16} aria-hidden="true" />Valider {lesImages(production.jobs.filter((j) => j.kind === 'image')) || 'les références'}</Button>
    </div>
  </Dialog>
