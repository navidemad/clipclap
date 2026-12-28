<script lang="ts">
import UserPlus from '@lucide/svelte/icons/user-plus';
import X from '@lucide/svelte/icons/x';
import { tick } from 'svelte';
import type { NouveauPersonnage } from '@/lib/serie';
import { card, field, hint, label } from '../ui';
import Button from '../ui/Button.svelte';

// Les personnages que cet épisode ajoute à la série. Facultatif : un champ vide laisse l’IA décider.
let {
  personnages = $bindable(),
  double,
  locked,
  onchange,
}: {
  personnages?: NouveauPersonnage[];
  /** Nom déjà porté dans la série (`draft.nomEnDouble`). */ double?: string;
  locked: boolean;
  onchange: () => void;
} = $props();
const nouveaux = $derived(personnages ?? []);
let bouton = $state<HTMLElement>();
async function ajouter() {
  personnages = [...nouveaux, { nom: '', role: '', type: '' }];
  onchange();
  await tick();
  document.getElementById(`nouveau-${nouveaux.length - 1}`)?.focus();
}
async function retirer(n: NouveauPersonnage) {
  const reste = nouveaux.filter((x) => x !== n);
  personnages = reste.length ? reste : undefined;
  onchange();
  await tick();
  bouton?.querySelector('button')?.focus();
}
</script>

{#if !locked || nouveaux.length}
  <section class="{card} grid gap-bloc" aria-labelledby="tNouveaux">
    <div class="grid gap-1">
      <h3 id="tNouveaux" class="text-lg font-semibold">Nouveau personnage <span class="text-sm font-normal text-fg-muted">· facultatif</span></h3>
      <p class="text-sm text-fg-muted">Les personnages de la série sont déjà là. Ajoute seulement ceux qui arrivent dans cet épisode : leur planche sera créée avec les images du film.</p>
    </div>
    {#each nouveaux as n, i (n)}
      <div class="grid gap-3 border-t border-border-subtle pt-bloc" role="group" aria-label="Nouveau personnage {i + 1}">
        <div class="grid grid-cols-2 gap-3">
          <label class={label}>Nom<input id="nouveau-{i}" class={field} placeholder="L’IA en choisit un" readonly={locked} bind:value={n.nom} {onchange} /></label>
          <label class={label}>Type<input class={field} placeholder="Comme les autres" readonly={locked} bind:value={n.type} {onchange} /></label>
        </div>
        <label class={label}>Rôle dans l’épisode<textarea class="{field} text-sm font-normal" rows="2" placeholder="Le nouveau patron, qui cache qu’il a racheté le garage." readonly={locked} bind:value={n.role} {onchange}></textarea></label>
        {#if !locked}<Button size="sm" variant="ghost" class="justify-self-start" aria-label="Retirer · {n.nom.trim() || `Nouveau personnage ${i + 1}`}" onclick={() => retirer(n)}><X size={14} aria-hidden="true" />Retirer</Button>{/if}
      </div>
    {/each}
    {#if locked}
      <p class={hint}>Pour en changer, demande-le dans la conversation.</p>
    {:else}
      <div bind:this={bouton}><Button size="sm" onclick={ajouter}><UserPlus size={16} aria-hidden="true" />{nouveaux.length ? 'Ajouter un autre personnage' : 'Ajouter un personnage'}</Button></div>
    {/if}
    <p role="status" class="text-sm font-semibold text-danger empty:hidden">{double ? `✕ ${double} est déjà dans la série. Pour son retour, écris-le dans l’épisode et retire ce bloc. Sinon, change ce nom.` : ''}</p>
  </section>
{/if}
