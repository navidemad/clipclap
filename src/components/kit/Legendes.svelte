<script module lang="ts">
export { motif, name };
</script>

{#snippet name(text: string)}
  <code class="rounded-sm bg-sunk px-1 text-xs text-fg-muted">{text}</code>
{/snippet}
<!-- Nom du motif, tel que DESIGN.md (section 4) l'appelle : test/design.test.js vérifie qu'aucun ne manque ici -->
{#snippet motif(title: string)}
  <h3 class="text-xs font-semibold text-fg-muted">{title}</h3>
{/snippet}
