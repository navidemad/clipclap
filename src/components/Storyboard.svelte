<script lang="ts">
import Clapperboard from '@lucide/svelte/icons/clapperboard';
import type { Scene } from '@/lib/parse';
import { sentenceStart } from '@/lib/text';

let { scene }: { scene: Pick<Scene, 'n' | 'title' | 'change'> } = $props();
</script>

<div class="size-full bg-linear-to-b from-accent-soft to-sunk">
  <div class="absolute left-[10%] right-[16%] top-[15%] grid gap-3 wrap-anywhere">
    <p class="flex items-center gap-2 text-xs font-semibold text-fg-muted">
      <Clapperboard size={16} aria-hidden="true" />Storyboard · Scène {scene.n}
    </p>
    <p class="line-clamp-2 text-xl font-bold">{scene.title}</p>
    {#if scene.change}<p class="line-clamp-3 text-sm text-fg-muted">{sentenceStart(scene.change)}</p>{/if}
  </div>
</div>
