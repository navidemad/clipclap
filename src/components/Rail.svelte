<script lang="ts">
import RadarIcon from '@lucide/svelte/icons/radar';
import Settings from '@lucide/svelte/icons/settings';
import type { Snippet } from 'svelte';
import Brand from './Brand.svelte';
import type { View } from './ProjectBar.svelte';
import { tooltip } from './tooltip';
import Button from './ui/Button.svelte';

// Rail global (DESIGN.md, « Rail ») : ce qui ne dépend pas du film ouvert. Le bandeau ne parle plus que du film.
let { view, onnav, children }: { children: Snippet; view: View; onnav: (v: View) => void } = $props();
</script>

<nav aria-label="Studio" class="sticky top-0 z-40 flex h-dvh w-24 shrink-0 flex-col items-center gap-2 overflow-y-auto border-r border-border-subtle bg-sunk py-3">
  <div class="mb-2"><Brand size={32} stacked /></div>
  {@render children()}
  <div use:tooltip={'Radar TikTok'} data-tip-right>
    <Button variant="ghost" size="rail" aria-label="Radar TikTok" aria-current={view === 'radar' ? 'page' : undefined} onclick={() => onnav('radar')}>
      <RadarIcon size={22} aria-hidden="true" />Radar
    </Button>
  </div>
  <span class="grow"></span>
  <Button variant="ghost" size="rail" aria-current={view !== 'create' && view !== 'prod' && view !== 'radar' ? 'page' : undefined} onclick={() => onnav('accounts')}>
    <Settings size={22} aria-hidden="true" />Réglages
  </Button>
</nav>
