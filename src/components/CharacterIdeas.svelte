<script lang="ts">
import Plus from '@lucide/svelte/icons/plus';
import Sparkles from '@lucide/svelte/icons/sparkles';
import { puce } from './ui';

let { value, onpick, busy }: { value: string; onpick: (idea: string) => void; busy?: string } = $props();
const ideas = ['fruit humanoïde', 'parfum humanoïde', 'légume humanoïde', 'objet de cuisine humanoïde'];
</script>

<div class="flex flex-wrap gap-controle" role="group" aria-label="Idées de personnages">
  {#each ideas as idea (idea)}
    {const active = $derived(value.trim().toLowerCase() === idea)}
    {const Icon = $derived(active ? Sparkles : Plus)}
    <button type="button" aria-pressed={active} disabled={!!busy} title={busy} onclick={() => onpick(idea)}
      class={puce}>
      <Icon size={12} aria-hidden="true" />{idea}
    </button>
  {/each}
</div>
