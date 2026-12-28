<script lang="ts">
import Copy from '@lucide/svelte/icons/copy';
import { toast } from '@/lib/feedback.svelte';
import { modKey } from '@/lib/platform';
import { dialogActions, field, hint } from '../ui';
import Button from '../ui/Button.svelte';
import Dialog from '../ui/Dialog.svelte';

// La consigne d’une scène, en anglais, à lire ou à copier. Dans sa fenêtre : dépliée sur place, elle étirait la page Histoire.
let dialog = $state<HTMLDialogElement>();
let zone = $state<HTMLTextAreaElement>();
let n = $state(0);
let texte = $state('');
let manuel = $state(false);
const id = $props.id();
export function open(scene: number, notes: string[]) {
  n = scene;
  texte = notes.join('\n\n');
  manuel = false;
  dialog?.showModal();
}
async function copier() {
  try {
    await navigator.clipboard.writeText(texte);
    manuel = false;
    toast('Consigne copiée');
  } catch {
    manuel = true;
    zone?.select();
  }
}
</script>

<Dialog heading="Consigne pour l’IA · Scène {n}" width="wide" bind:element={dialog} aria-labelledby={id}>
  <div class="grid gap-bloc">
    <p class={hint}>Ce texte s’adresse aux IA d’images et de vidéos, surtout en anglais. Les répliques se lisent et se corrigent dans l’histoire.</p>
    <textarea bind:this={zone} readonly spellcheck="false" aria-label="Consigne de la scène {n}, en anglais" class="{field} h-[50vh] text-sm" value={texte}></textarea>
    {#if manuel}<p role="alert" class="text-sm text-danger">Copie automatique impossible. Copie le texte sélectionné avec {modKey()} + C.</p>{/if}
    <div class={dialogActions}><Button onclick={copier}><Copy size={16} aria-hidden="true" />Copier la consigne</Button></div>
  </div>
</Dialog>
