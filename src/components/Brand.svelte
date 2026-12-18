<script lang="ts">
// Logo et nom du studio (DESIGN.md, section 12) : la marque n'a qu'un seul dessin dans l'interface.
// `compact` : dans le bandeau large, le logo reste seul pour laisser la ligne aux étapes.
// `label={false}` : dans le rail, le nom n’est lu que par les lecteurs d’écran.
let { size = 40, compact = false, label = true }: { size?: number; compact?: boolean; label?: boolean } = $props();
</script>

<span class="flex min-w-0 items-center gap-2.5">
  <img src="/logo.svg" alt="" width={size} height={size} class="shrink-0" />
  <span class="font-display text-lg leading-tight font-bold {!label ? 'sr-only' : compact ? '@min-[1360px]:sr-only' : ''}">ClipClap</span>
</span>
