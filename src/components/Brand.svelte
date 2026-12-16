<script lang="ts">
// Logo et nom du studio (DESIGN.md, section 12) : la marque n'a qu'un seul dessin dans l'interface.
let { size = 40 }: { size?: number } = $props();
</script>

<span class="flex min-w-0 items-center gap-2.5">
  <img src="/logo.svg" alt="" width={size} height={size} class="shrink-0" />
  <span class="font-display text-lg leading-tight font-bold">Studio TikTok</span>
</span>
