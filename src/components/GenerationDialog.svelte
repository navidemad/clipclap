<script lang="ts">
import Check from '@lucide/svelte/icons/check';
import { production } from '@/lib/production.svelte';
import type { Suites } from '@/lib/suites';
import { estHiggsfield } from '@/lib/tabs';
import SuitesRemplacement from './SuitesRemplacement.svelte';
import { dialogActions } from './ui';
import Button from './ui/Button.svelte';
import Dialog from './ui/Dialog.svelte';
import Switch from './ui/Switch.svelte';

let {
  count = 1,
  parallele = false,
  anticiper = false,
  kept = '',
  label,
  video,
  pending,
  ready,
  suite,
  onconfirm,
}: {
  count?: number;
  parallele?: boolean;
  anticiper?: boolean;
  kept?: string;
  label: string;
  video: boolean;
  pending: boolean;
  ready: boolean;
  /** Ce que la nouvelle image retire du film (`production.suites`). */
  suite?: Suites;
  onconfirm: (deuxImages?: boolean, avecClaude?: boolean) => void;
} = $props();
const id = $props.id();
let deuxImages = $state(false);
let avecClaude = $state(false);
let dialog = $state<HTMLDialogElement>();
export function open() {
  // Higgsfield a sa propre confirmation, avec le prix : une seule fenêtre à lire avant de payer.
  if (video && estHiggsfield(production.prochainMoteur)) return onconfirm();
  deuxImages = false;
  avecClaude = false;
  dialog?.showModal();
}
</script>

<Dialog heading={count>1?'Confirmer le lot':'Nouvelle génération'} width="short" bind:element={dialog} aria-labelledby={id} aria-describedby="{id}-detail">
  <div class="grid gap-4">
    <div id="{id}-detail" class="grid gap-2 text-sm">
      <p class="font-semibold">{label}</p>
      {#if kept}<p>Prises conservées · scènes {kept}</p>{/if}
      <p>{#if count>1}{count} générations sur {video?'Grok':'ChatGPT'}. Chaque demande envoyée peut compter dans ton quota.{:else}Cette demande compte pour une génération de plus sur {video?'Grok':'ChatGPT'}. Une fois envoyée, elle ne peut plus être annulée.{/if}</p>
      {#if parallele && !video}
        <Switch label="Générer deux images à la fois" bind:checked={deuxImages} onchange={()=>avecClaude=false}
          description="ClipClap attend les références et repasse à une image si ton quota est faible. Si une image échoue, l’autre peut déjà compter dans ton quota." />
        {#if anticiper && deuxImages}
          <Switch label="Écrire les prompts avec Claude pendant les images" bind:checked={avecClaude}
            description="Claude reçoit les images et les planches avant ta validation. Chaque prompt peut compter dans ton quota Claude. Tu valideras les images puis le prix avant toute vidéo." />
        {/if}
      {/if}
      {#if pending}<p>Le résultat précédent peut encore arriver. Une nouvelle demande remplacera celle à récupérer.</p>{/if}
      {#if ready && video}<p>La vidéo actuelle restera dans les prises. Si tu la remplaces, il faudra refaire le montage et recaler les sous-titres de cette scène.</p>
      {:else if ready}<p>L’image actuelle restera dans les prises.</p>{/if}
      {#if suite}<SuitesRemplacement {suite} />{/if}
    </div>
    <div class={dialogActions}>
      <Button onclick={() => dialog?.close()}>Annuler</Button>
      <Button variant="primary" onclick={() => {dialog?.close();if(parallele && !video && deuxImages && anticiper && avecClaude) onconfirm(true,true); else onconfirm(parallele && !video && deuxImages);}}><Check size={16} aria-hidden="true" />{count>1?'Confirmer les '+count+' générations':'Confirmer la génération'}</Button>
    </div>
  </div>
</Dialog>
