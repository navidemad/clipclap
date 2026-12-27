<script lang="ts">
import { type Choix, choixDe, type Ecran } from '@/lib/creation';
import { draft } from '@/lib/draft.svelte';
import { durationLabel } from '@/lib/text';
import { card } from '../ui';
import Button from '../ui/Button.svelte';

// Les choix faits, dans l’ordre des écrans. En colonne étroite à côté de la proposition, en vignettes avant la demande.
let { writer, etroit = false, onmodifier }: { writer: string; etroit?: boolean; onmodifier: (e: Ecran) => void } = $props();
const choix = $derived(choixDe(draft.d, writer));
</script>

{#snippet ligne(c: Choix)}
  <div class="grid min-w-0 content-start gap-1 wrap-anywhere">
    <dt class="text-xs text-fg-muted">{c.nom}</dt>
    <dd class="grid gap-1"><span class="line-clamp-3 font-semibold">{c.valeur}</span>{#if c.detail}<span class="line-clamp-3 text-sm text-fg-muted">{c.detail}</span>{/if}</dd>
  </div>
{/snippet}

{#if etroit}
  {#if draft.d.frames.length}
    <!-- La source reste sous les yeux pendant qu’on juge son adaptation. -->
    <div class="grid grid-cols-6 gap-1">
      {#each draft.d.frames as f, i (i)}<img src={f.data} alt="Image clé {i + 1} à {durationLabel(f.t)}" class="aspect-[9/16] w-full rounded-xs bg-sunk object-contain" />{/each}
    </div>
  {/if}
  <dl class="grid gap-bloc">
    {#each choix as c (c.nom)}
      <div class="flex items-start justify-between gap-3 border-t border-border-subtle pt-3">
        {@render ligne(c)}
        <Button size="sm" variant="ghost" class="shrink-0" aria-label="Modifier · {c.nom}" onclick={() => onmodifier(c.ecran)}>Modifier</Button>
      </div>
    {/each}
  </dl>
{:else}
  <dl class="grid grid-cols-5 gap-bloc">
    {#each choix as c (c.nom)}
      <div class="{card} flex min-w-0 flex-col gap-bloc">
        {@render ligne(c)}
        {#if c.image}<img src={c.image} alt="" class="h-40 w-full rounded-sm bg-sunk object-contain" />{/if}
        <Button size="sm" class="mt-auto self-start" aria-label="Modifier · {c.nom}" onclick={() => onmodifier(c.ecran)}>Modifier</Button>
      </div>
    {/each}
  </dl>
{/if}
