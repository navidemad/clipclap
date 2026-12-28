<script lang="ts">
import Check from '@lucide/svelte/icons/check';
import type { Snippet } from 'svelte';
import { pastille } from '../ui';

// Un choix montré par son exemple (DESIGN.md, « Vignette de choix ») : l’image d’abord, puis son nom et ce qu’il change.
// Sans `choisi`, c’est une porte d’entrée : un clic ouvre la suite au lieu de cocher.
let {
  titre,
  detail,
  choisi,
  conseil,
  busy,
  enLigne = false,
  onclick,
  ondrop,
  visuel,
  extra,
}: {
  titre: string;
  detail?: string;
  choisi?: boolean;
  /** Pourquoi ce choix est conseillé. Vide : il ne l’est pas. */
  conseil?: string;
  busy?: string;
  /** Exemple à gauche du texte, pour un choix qui ouvre la suite sous lui. */
  enLigne?: boolean;
  onclick: () => void;
  ondrop?: (file: File) => void;
  visuel: Snippet;
  extra?: Snippet;
} = $props();
// Le nom lu à voix haute est le titre seul : l’exemple et le conseil le complètent.
const id = $props.id();
</script>

<button type="button" aria-labelledby="{id}-titre" aria-describedby="{id}-detail" aria-pressed={choisi} disabled={!!busy} title={busy} {onclick}
  ondrop={(e) => { const file = e.dataTransfer?.files[0]; if (!ondrop || !file) return; e.preventDefault(); ondrop(file); }}
  class="flex min-w-0 {enLigne ? '' : 'flex-col'} overflow-hidden rounded-card border border-border-strong bg-raised text-left hover:border-accent disabled:cursor-not-allowed aria-pressed:border-spark aria-pressed:bg-accent-soft aria-pressed:ring-2 aria-pressed:ring-spark">
  {@render visuel()}
  <span class="grid gap-1 p-3 wrap-anywhere {enLigne ? 'content-center' : 'content-start'}">
    <span class="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold">
      <span class="flex min-w-0 items-center gap-2">{#if choisi}<Check size={16} strokeWidth={3} class="shrink-0 text-spark" aria-hidden="true" />{/if}<span id="{id}-titre">{titre}</span></span>
      {#if conseil}<span class="{pastille} border border-link text-link">Conseillé</span>{/if}
    </span>
    <span id="{id}-detail" class="grid gap-1">
      {#if detail}<span class="text-xs text-fg-muted">{detail}</span>{/if}
      {@render extra?.()}
      {#if conseil}<span class="text-xs text-link">{conseil}</span>{/if}
    </span>
  </span>
</button>
