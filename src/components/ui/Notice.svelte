<script lang="ts">
import { onMount, type Snippet } from 'svelte';

// Le ton dit le sens ; la couleur en découle ici et nulle part ailleurs.
const tones = {
  info: { box: 'bg-info-soft', title: 'text-info', role: 'status' },
  warning: { box: 'bg-warning-soft', title: 'text-warning', role: 'status' },
  danger: { box: 'border border-danger bg-danger-soft', title: 'text-danger', role: 'alert' },
} as const;
let {
  tone,
  title,
  id,
  class: place = '',
  children,
  aside,
  extra,
}: {
  /** `info` : en cours. `warning` : à vérifier. `danger` : échec, à régler. */
  tone: keyof typeof tones;
  title?: string;
  /** Pour `aria-describedby` sur le champ en cause. */
  id?: string;
  /** Placement dans le parent seulement (`grow`, `m-10`) : test/design.test.js refuse le reste */
  class?: string;
  /** Le message : avec le titre, c'est tout ce qui est annoncé. */
  children?: Snippet;
  /** À droite du message, hors des annonces : un bouton, un chronomètre. */
  aside?: Snippet;
  /** Sous le message, hors des annonces : un texte qui défile, un détail. */
  extra?: Snippet;
} = $props();
// Monter la région vide avant son message, y compris si l’encart apparaît pendant une opération.
let ready = $state(false);
onMount(() => {
  ready = true;
});
const t = $derived(tones[tone]);
</script>

<div class="grid min-w-0 gap-2 rounded-control p-3 text-sm [overflow-wrap:anywhere] {t.box} {place}">
  <div class="flex items-center gap-3">
    <div {id} role={t.role} aria-live={t.role === 'status' ? 'polite' : undefined} class="grid min-w-0 grow gap-1">
      {#if ready}
        {#if title}<p class="text-base font-semibold {t.title}">{title}</p>{/if}
        {@render children?.()}
      {/if}
    </div>
    {#if aside}<div class="shrink-0">{@render aside()}</div>{/if}
  </div>
  {@render extra?.()}
</div>
