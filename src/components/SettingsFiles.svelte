<script lang="ts">
import FolderOpen from '@lucide/svelte/icons/folder-open';
import { exampleDir } from '@/lib/platform';
import { preparation } from '@/lib/preparation.svelte';
import { production } from '@/lib/production.svelte';
import { settings } from '@/lib/settings.svelte';
import { safe } from '@/lib/util';
import { card, hint } from './ui';
import Button from './ui/Button.svelte';
import Notice from './ui/Notice.svelte';

const dossier = $derived(production.outDir?.name ?? `Téléchargements/${safe(settings.folder)}`);
</script>

<section class="{card} grid gap-bloc" aria-labelledby="tOut">
  <h2 id="tOut" class="flex items-center gap-2 text-lg font-semibold"><FolderOpen size={20} class="shrink-0 text-link" aria-hidden="true" />Où ranger tes films ?</h2>
  {#if preparation.dossier}
    <Notice tone="warning" title="Dossier à choisir à nouveau">
      <p>ClipClap n’a plus l’autorisation d’écrire dans « {dossier} ».</p>
    </Notice>
  {/if}
  <div class="flex items-center gap-3 rounded-control bg-input p-3">
    <dl class="grid min-w-0 grow gap-1">
      <dt class="text-xs text-fg-muted">Dossier actuel</dt>
      <dd class="select-text font-mono text-sm wrap-anywhere">{dossier}</dd>
    </dl>
    {#if production.outDir}
      <Button variant="ghost" size="sm" onclick={() => production.clearOutDir()}>Revenir à Téléchargements</Button>
    {/if}
    <Button size="sm" title="Par exemple, {exampleDir()}" onclick={() => production.chooseOutDir()}>Changer de dossier</Button>
  </div>
  <p class={hint}>ClipClap y crée un dossier par film, avec ses images, ses vidéos et le MP4 monté.</p>
</section>
