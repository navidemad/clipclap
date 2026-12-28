<script lang="ts">
import PenLine from '@lucide/svelte/icons/pen-line';
import type { conceptsConseilles } from '@/lib/conseilConcept';
import { renderMd } from '@/lib/text';
import { pastille } from '../ui';
import Button from '../ui/Button.svelte';

// Les trois concepts, chacun avec son bouton. Le conseil de l’IA est sur celui qu’elle nomme, jamais sous le dernier de la liste.
let {
  pistes,
  auteur,
  busy,
  onchoisir,
}: { pistes: NonNullable<ReturnType<typeof conceptsConseilles>>; auteur: string; busy: boolean; onchoisir: (n: number) => void } = $props();
</script>

{@html renderMd(pistes.avant)}
{#each pistes.concepts as piste (piste.n)}
  <div class="mt-4 flex items-start gap-bloc border-t border-border-subtle pt-4">
    <div class="min-w-0 flex-1">
      {@html renderMd(piste.texte)}
      {#if piste.conseil}<div class="text-sm text-link">{@html renderMd(piste.conseil)}</div>{/if}
    </div>
    {#if piste.conseil}<span class="{pastille} my-1 shrink-0 border border-link text-link">Conseillé par {auteur}</span>{/if}
    {#if !busy}<Button size="sm" title={piste.title} aria-label="Développer ce concept · {piste.n} — {piste.title}" onclick={() => onchoisir(piste.n)}><PenLine size={14} aria-hidden="true" />Développer ce concept</Button>{/if}
  </div>
{/each}
{#if pistes.apres}<div class="mt-4 border-t border-border-subtle pt-4">{@html renderMd(pistes.apres)}</div>{/if}
