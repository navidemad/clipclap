<script lang="ts">
import Button from './ui/Button.svelte';

let {
  label,
  video,
  pending,
  ready,
  onconfirm,
}: {
  label: string;
  video: boolean;
  pending: boolean;
  ready: boolean;
  onconfirm: () => void;
} = $props();
const id = $props.id();
let dialog: HTMLDialogElement;
export function open() {
  dialog.showModal();
}
</script>

<dialog bind:this={dialog} aria-labelledby={id} aria-describedby="{id}-detail"
  class="m-auto w-full max-w-[500px] rounded-card border border-border-strong bg-raised p-6 text-fg backdrop:bg-black/60">
  <div class="grid gap-4">
    <h2 {id} class="font-display text-lg font-bold">Nouvelle génération</h2>
    <div id="{id}-detail" class="grid gap-2 text-sm">
      <p class="font-semibold">{label}</p>
      <p>Cette demande compte pour une génération de plus. Une fois envoyée, elle ne peut plus être annulée.</p>
      {#if pending}<p>Le résultat précédent peut encore arriver. Une nouvelle demande remplacera celle à récupérer.</p>{/if}
      {#if ready && video}<p>La vidéo actuelle restera dans les prises. Si tu la remplaces, il faudra refaire le montage et recaler les sous-titres de cette scène.</p>
      {:else if ready}<p>L’image actuelle restera dans les prises. Vérifie les éléments qui en dépendent après son remplacement.</p>{/if}
    </div>
    <div class="flex flex-wrap justify-end gap-3">
      <Button onclick={() => dialog.close()}>Annuler</Button>
      <Button variant="primary" onclick={() => {dialog.close();onconfirm();}}>Confirmer la génération</Button>
    </div>
  </div>
</dialog>
