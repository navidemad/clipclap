<script lang="ts">
import LifeBuoy from '@lucide/svelte/icons/life-buoy';
import RadarIcon from '@lucide/svelte/icons/radar';
import Settings from '@lucide/svelte/icons/settings';
import { type Snippet, tick } from 'svelte';
import { production } from '@/lib/production.svelte';
import Accounts from './Accounts.svelte';
import Brand from './Brand.svelte';
import type { View } from './ProjectBar.svelte';
import { tooltip } from './tooltip';
import Button from './ui/Button.svelte';

// Rail global (DESIGN.md, « Rail ») : ce qui ne dépend pas du film ouvert. Le bandeau ne parle plus que du film.
// Le dépannage ferme la colonne, dans le coin : c'est là qu'on le cherche quand quelque chose bloque.
let { view, onnav, children }: { children: Snippet; view: View; onnav: (v: View) => void } = $props();
const pages = [
  ['settings', 'Réglages', 'Réglages', Settings],
  ['help', 'Aide', 'Aide · Dépannage et journal', LifeBuoy],
] as const;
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
  <Accounts compact conn={production.conn} oncheck={() => production.checkConnections()} onaccount={async (site) => {
    onnav('help');
    await tick();
    document.getElementById('guide-' + (site === 'gpt' ? 'codex' : site))?.focus();
  }} />
  {#each pages as [v, label, name, Icon] (v)}
    <div use:tooltip={name} data-tip-right>
      <Button variant="ghost" size="rail" aria-label={name} aria-current={view === v ? 'page' : undefined} onclick={() => onnav(v)}>
        <Icon size={22} aria-hidden="true" />{label}
      </Button>
    </div>
  {/each}
</nav>
