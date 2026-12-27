<script lang="ts">
// Intitulé d’une section du rail. Sa hauteur est comptée par `placesDuRail`.
let { label, reduit = false }: { label: string; reduit?: boolean } = $props();
</script>

<h2 class="border-t border-border-subtle text-xs font-medium text-fg-muted {reduit ? 'mt-1 pt-1.5 text-center' : 'mt-2 px-3 pt-3'}">{label}</h2>
