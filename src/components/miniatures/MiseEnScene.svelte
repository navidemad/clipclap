<script lang="ts">
import type { MISES_EN_SCENE } from '@/lib/thumbnail';

// Croquis d’une composition : qui domine le cadre, d’où on le regarde. Dessiné ici, sans image à charger.
let { cle }: { cle: (typeof MISES_EN_SCENE)[number]['cle'] } = $props();
</script>

{#snippet perso(x: number, y: number, t: number, ton = 'fill-link')}
  <circle cx={x} cy={y} r={t} class={ton} /><path d="M{x - t * 1.7} {y + t * 4.2} q0 {-t * 2.9} {t * 1.7} {-t * 2.9} t{t * 1.7} {t * 2.9}z" class={ton} />
{/snippet}
<svg viewBox="0 0 96 60" class="w-full rounded-sm bg-sunk" aria-hidden="true">
  {#if cle === 'visage'}
    <circle cx="48" cy="34" r="30" class="fill-link" /><circle cx="37" cy="30" r="4" class="fill-app" /><circle cx="59" cy="30" r="4" class="fill-app" /><ellipse cx="48" cy="47" rx="6" ry="7" class="fill-app" />
  {:else if cle === 'plongee'}
    <path d="M0 60 L48 40 L96 60z" class="fill-border-strong" /><path d="M24 60 L40 20 H56 L72 60z" class="fill-link" /><circle cx="48" cy="13" r="8" class="fill-link" />
  {:else if cle === 'duel'}
    <path d="M51 0 L43 28 H50 L44 60 L58 24 H50 L57 0z" class="fill-spark" />{@render perso(20, 24, 9)}{@render perso(76, 24, 9, 'fill-fg-muted')}
  {:else if cle === 'geant'}
    {@render perso(48, 18, 14)}<path d="M10 60v-9h8v-6h9v15zM68 60v-13h9v5h9v8z" class="fill-spark" />
  {:else if cle === 'objet'}
    <circle cx="33" cy="23" r="15" fill="none" stroke-width="7" class="stroke-spark" /><path d="M45 31 L78 50 M66 43 l-5 8 M74 47 l-5 8" stroke-width="7" class="stroke-spark" />{@render perso(80, 24, 4)}
  {:else}
    {@render perso(48, 16, 9, 'fill-spark')}{#each [8, 24, 40, 56, 72, 88] as x (x)}{@render perso(x, 45, 6, 'fill-fg-muted')}{/each}
  {/if}
</svg>
