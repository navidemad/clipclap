<script lang="ts">
import Plus from '@lucide/svelte/icons/plus';
import Sparkles from '@lucide/svelte/icons/sparkles';

let { value, onpick, busy }: { value: string; onpick: (idea: string) => void; busy?: string } = $props();
const ideas = ['fruit humanoïde', 'parfum humanoïde', 'légume humanoïde', 'objet de cuisine humanoïde'];
</script>

<div class="flex flex-wrap gap-1.5" role="group" aria-label="Idées de personnages">
  {#each ideas as idea (idea)}
    {const active = $derived(value.trim().toLowerCase() === idea)}
    {const Icon = $derived(active ? Sparkles : Plus)}
    <button type="button" aria-pressed={active} disabled={!!busy} title={busy} onclick={() => onpick(idea)}
      class="inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3 text-xs hover:border-accent
        {active ? 'bg-accent/15 border-accent text-link' : 'border-border-strong text-fg-muted'}">
      <Icon size={12} aria-hidden="true" />{idea}
    </button>
  {/each}
</div>
