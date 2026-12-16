<script lang="ts">
import { segment, segmentGroup } from './ui';

let {
  takes,
  urls,
  selected,
  video = false,
  busy = false,
  onchoose,
}: {
  takes: string[];
  urls: Record<string, string>;
  selected: string;
  video?: boolean;
  busy?: boolean;
  onchoose: (id: string) => void;
} = $props();
</script>

<div class="{segmentGroup} max-w-full overflow-x-auto" role="group" aria-label="Prises écartées">
  {#each takes as id,i (id)}
    <button type="button" class="{segment} grid shrink-0 justify-items-center gap-1 py-1"
      aria-pressed={selected===id} disabled={busy} title={busy?'Attends la fin de l’enregistrement.':undefined} onclick={()=>onchoose(id)}>
      {#if urls[id]}
        {#if video}
          <video class="h-16 w-12 object-contain" src={urls[id]} muted preload="metadata" aria-hidden="true"></video>
        {:else}
          <img class="h-16 w-12 object-contain" src={urls[id]} alt="" loading="lazy"/>
        {/if}
      {/if}
      <span>{#if selected===id}<span aria-hidden="true">✓ </span>{/if}Prise {takes.length-i}</span>
    </button>
  {/each}
</div>
