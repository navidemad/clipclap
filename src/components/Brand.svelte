<script lang="ts">
// Logo et nom du studio (DESIGN.md, section 12) : la marque n'a qu'un seul dessin dans l'interface.
let { size = 40, stacked = false }: { size?: number; stacked?: boolean } = $props();
</script>

<span class="flex min-w-0 items-center {stacked ? 'flex-col gap-1' : 'gap-2.5'}">
  <img src="/logo.svg" alt="" width={size} height={size} class="shrink-0" />
  <span class="font-display leading-tight font-bold {stacked ? 'text-xs' : 'text-lg'}">ClipClap</span>
</span>
