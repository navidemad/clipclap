<script lang="ts">
import FolderOpen from '@lucide/svelte/icons/folder-open';
import { exampleDir } from '@/lib/platform';
import { production } from '@/lib/production.svelte';
import { saveSettings as changed, settings } from '@/lib/settings.svelte';
import { safe } from '@/lib/util';
import Enregistre from './Enregistre.svelte';
import { card, field, hint, label } from './ui';
import Button from './ui/Button.svelte';

const path = $derived(`${production.outDir?.name ?? `Téléchargements/${safe(settings.folder)}`}/${production.folder || '<titre du film>'}`);
</script>

<section class="{card} grid gap-bloc" aria-labelledby="tOut">
  <h2 id="tOut" class="flex items-center gap-2 text-lg font-semibold"><FolderOpen size={20} class="shrink-0 text-link" aria-hidden="true" />Dossier des films</h2>
  <label class={label} for="projectPath">{production.folder?'Chemin du film ouvert':'Exemple de chemin pour un film'}</label>
  <div class="flex items-center gap-3">
    <input id="projectPath" readonly title={path} value={path}
      class="{field} min-w-0 flex-1 truncate font-mono text-xs" />
    <Button variant="secondary" size="sm" title="Par exemple, {exampleDir()}" onclick={() => production.chooseOutDir()}>
      <FolderOpen size={16} aria-hidden="true" />Choisir un dossier
    </Button>
  </div>
  <div class="flex items-center justify-between gap-3">
    <p class={hint}>ClipClap crée un sous-dossier par film.
      {#if production.outDir && !production.outDir.id}Choisis à nouveau ce dossier pour autoriser ClipClap à y écrire.{/if}</p>
    {#if production.outDir}
      <Button variant="ghost" size="sm" onclick={() => production.clearOutDir()}>Revenir à Téléchargements</Button>
    {/if}
  </div>
    <section class="grid gap-3" aria-labelledby="tTech">
      <div class="flex items-baseline gap-3">
        <h3 id="tTech" class="font-semibold">Téléchargements</h3>
        <Enregistre section="tech" />
      </div>
      <div class="grid grid-cols-2 gap-4">
        <label class={label}
          >Dossier dans Téléchargements (si aucun dossier choisi)
          <input type="text" class="{field} font-mono font-normal" bind:value={settings.folder} onchange={() => changed('tech')} />
        </label>
      </div>
    </section>
</section>
