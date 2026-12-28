<script lang="ts">
import Pencil from '@lucide/svelte/icons/pencil';
import X from '@lucide/svelte/icons/x';
import { type Choix, choixDe, type Ecran, type Retrait } from '@/lib/creation';
import { draft } from '@/lib/draft.svelte';
import { reportIssue } from '@/lib/feedback.svelte';
import { durationLabel } from '@/lib/text';
import Button from '../ui/Button.svelte';

// Les choix faits, dans l’ordre des écrans, une ligne chacun. En colonne étroite à côté de la proposition.
let { etroit = false, onmodifier }: { etroit?: boolean; onmodifier: (e: Ecran) => void } = $props();
const choix = $derived(choixDe(draft.d, draft.retours));
const retirer = (quoi: Retrait) => draft.retirer(quoi).catch(() => reportIssue('Réglage non retiré. Vérifie l’espace libre et réessaie.'));
</script>

{#snippet geste({ nom, ecran, retrait }: Choix)}
  {#if ecran}
    <Button size="sm" variant="ghost" class="shrink-0" aria-label="Modifier · {nom}" onclick={() => onmodifier(ecran)}><Pencil size={14} aria-hidden="true" />Modifier</Button>
  {:else if retrait}
    <Button size="sm" variant="ghost" class="shrink-0" aria-label="Retirer · {nom}" disabled={draft.busy} title={draft.busy ? draft.status : undefined} onclick={() => retirer(retrait)}><X size={14} aria-hidden="true" />Retirer</Button>
  {/if}
{/snippet}

{#if etroit && draft.d.frames.length}
  <!-- La source reste sous les yeux pendant qu’on juge son adaptation. -->
  <div class="grid grid-cols-6 gap-1">
    {#each draft.d.frames as f, i (i)}<img src={f.data} alt="Image clé {i + 1} à {durationLabel(f.t)}" class="aspect-[9/16] w-full rounded-xs bg-sunk object-contain" />{/each}
  </div>
{/if}
<dl class="grid">
  {#each choix as c (c.nom)}
    <div class="flex gap-3 border-t border-border-subtle first:border-t-0 {etroit ? 'items-start py-bloc' : 'min-h-12 items-center py-1'}">
      <div class="min-w-0 flex-1 wrap-anywhere {etroit ? 'grid gap-1' : 'flex items-center gap-bloc'}">
        <dt class="text-xs text-fg-muted {etroit ? '' : 'w-32 shrink-0'}">{c.nom}</dt>
        <dd class={etroit ? 'grid gap-1' : 'flex min-w-0 flex-1 items-center gap-3'}>
          {#if c.image && !etroit}<img src={c.image} alt="" class="size-9 shrink-0 rounded-sm bg-sunk object-cover object-[50%_20%]" />{/if}
          <span class={etroit ? 'grid gap-1' : 'flex min-w-0 flex-1 items-baseline gap-3'}>
            <span class="line-clamp-2 font-semibold {etroit ? '' : 'shrink-0 max-w-[60%]'}">{c.valeur}</span>
            {#if c.detail}<span class="text-sm text-fg-muted {!etroit ? 'line-clamp-1' : c.ecran === 'source' ? 'line-clamp-7' : 'line-clamp-3'}" title={c.detail}>{c.detail}</span>{/if}
          </span>
        </dd>
      </div>
      {@render geste(c)}
    </div>
  {/each}
</dl>
