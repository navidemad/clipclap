<script lang="ts">
import CircleCheck from '@lucide/svelte/icons/circle-check';
import Clapperboard from '@lucide/svelte/icons/clapperboard';
import Pencil from '@lucide/svelte/icons/pencil';
import { GROUPS } from '@/lib/refs';

const hints = {
  todo: { icon: Pencil, text: 'Tes projets à reprendre ou à corriger' },
  run: { icon: Clapperboard, text: 'Tes projets en traitement' },
  done: { icon: CircleCheck, text: 'Tes scénarios générés et tes montages préparés' },
};
</script>

<div class="grid gap-4 text-xs text-fg-muted">
  {#each GROUPS as [id, label] (id)}
    {const Icon = $derived(hints[id].icon)}
    <div class="grid gap-2">
      <h2 class="px-2 font-semibold">{label}</h2>
      <p class="flex items-center gap-2.5 rounded-control border border-dashed border-border-strong p-1.5 pr-3">
        <span class="grid aspect-[9/16] h-10 shrink-0 place-items-center rounded-xs bg-input">
          <Icon size={14} aria-hidden="true" />
        </span>
        {hints[id].text}
      </p>
    </div>
  {/each}
  <p class="px-2">Tes projets s’enregistrent ici, sur cet ordinateur.</p>
</div>
