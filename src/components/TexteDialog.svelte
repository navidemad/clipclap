<script lang="ts">
import Copy from '@lucide/svelte/icons/copy';
import { toast } from '@/lib/feedback.svelte';
import { modKey } from '@/lib/platform';
import { dialogActions, field, hint } from './ui';
import Button from './ui/Button.svelte';
import Dialog from './ui/Dialog.svelte';

// Un texte de l’IA à lire ou à copier, d’un seul bloc : la consigne d’une scène, ou la réponse entière. Dans sa fenêtre :
// déplié sur place, il étirait la page Histoire.
interface Contenu {
  titre: string;
  aide: string;
  /** Nom du champ, pour un lecteur d’écran. */
  nom: string;
  texte: string;
  copier: string;
  copie: string;
  /** Un long texte prend presque toute la hauteur. */
  long?: boolean;
}
let dialog = $state<HTMLDialogElement>();
let zone = $state<HTMLTextAreaElement>();
let contenu = $state.raw<Contenu>({ titre: '', aide: '', nom: '', texte: '', copier: '', copie: '' });
let manuel = $state(false);
const id = $props.id();
export function open(nouveau: Contenu) {
  contenu = nouveau;
  manuel = false;
  dialog?.showModal();
  if (zone) zone.scrollTop = 0;
}
async function copier() {
  try {
    await navigator.clipboard.writeText(contenu.texte);
    manuel = false;
    toast(contenu.copie);
  } catch {
    manuel = true;
    zone?.select();
  }
}
</script>

<Dialog heading={contenu.titre} width="wide" bind:element={dialog} aria-labelledby={id}>
  <div class="grid gap-bloc">
    <p class={hint}>{contenu.aide}</p>
    <textarea bind:this={zone} readonly spellcheck="false" aria-label={contenu.nom} class="{field} {contenu.long ? 'h-[65vh]' : 'h-[50vh]'} text-sm" value={contenu.texte}></textarea>
    {#if manuel}<p role="alert" class="text-sm text-danger">Copie automatique impossible. Copie le texte sélectionné avec {modKey()} + C.</p>{/if}
    <div class={dialogActions}><Button onclick={copier}><Copy size={16} aria-hidden="true" />{contenu.copier}</Button></div>
  </div>
</Dialog>
