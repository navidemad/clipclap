<script lang="ts">
import ChevronDown from '@lucide/svelte/icons/chevron-down';
import CircleCheck from '@lucide/svelte/icons/circle-check';
import History from '@lucide/svelte/icons/history';
import RefreshCw from '@lucide/svelte/icons/refresh-cw';
import SlidersHorizontal from '@lucide/svelte/icons/sliders-horizontal';
import { untrack } from 'svelte';
import { Catalogs, effortNames } from '@/lib/catalogs.svelte';
import { saveSettings as changed, choice, type Step, setChoice, settings, steps, storyWriter, writerName } from '@/lib/settings.svelte';
import { card, field, hint, label, voletTitre } from './ui';
import Button from './ui/Button.svelte';
import Notice from './ui/Notice.svelte';

// Le réglage fin, replié : les trois niveaux suffisent à presque tous les films. Un choix déjà actif s’ouvre tout seul,
// sinon rien à l’écran ne dirait pourquoi aucun niveau n’est coché.
const custom = $derived(settings.profile === 'custom');
let ouvert = $state(settings.profile === 'custom');
const writer = $derived(storyWriter());
const name = $derived(writerName(writer));
const gardes = $derived(steps.some(([key]) => choice(key).model || choice(key).effort));
const catalogs = new Catalogs();
const base = $derived(catalogs.get());
const automatic = $derived(base?.catalog?.models.find((m) => m.value === base.catalog?.model)?.name ?? base?.catalog?.model);
function reloadModels() {
  catalogs.clear();
  catalogs.load();
}
$effect(() => {
  // Changer d’IA vide la liste : les modèles de l’une n’existent pas chez l’autre.
  if (ouvert && writer) untrack(() => catalogs.load());
  return () => catalogs.clear();
});
// Choisir un modèle vaut accord : ces choix remplacent le niveau.
function choisir(step: Step, model: string, effort = '') {
  setChoice(step, model, effort);
  settings.profile = 'custom';
  catalogs.load();
  void changed('level');
}
function reprendre() {
  settings.profile = 'custom';
  void changed('level');
}
</script>

<details class="{card} group" bind:open={ouvert}>
  <summary class={voletTitre}>
    <SlidersHorizontal size={18} class="shrink-0 text-link" aria-hidden="true" />
    <span class="font-semibold">Choisir moi-même les modèles</span>
    <span class="grow text-fg-muted">{#if custom}<span class="inline-flex items-center gap-1 font-semibold text-success"><CircleCheck size={16} aria-hidden="true" />Choisi</span>{:else}Facultatif{/if}</span>
    <ChevronDown size={18} aria-hidden="true" class="text-fg-muted move group-open:rotate-180" />
  </summary>
  <!-- Le volet ouvert prend la largeur des niveaux au-dessus, il ne l’étire pas. -->
  <div class="mt-bloc grid w-0 min-w-full gap-bloc">
    <div class="flex items-center gap-cartes">
      <p class="{hint} max-w-[70ch]" aria-live="polite">{custom ? 'Tes choix remplacent les trois niveaux. Pour les quitter, choisis un niveau au-dessus.' : 'Dès que tu changes un modèle ou une réflexion, tes choix remplacent les trois niveaux.'} En automatique, la réflexion suit le niveau Équilibré.</p>
      <div class="flex shrink-0 gap-controle">
        {#if !custom && gardes}<Button size="sm" onclick={reprendre}><History size={16} aria-hidden="true" />Reprendre mes derniers choix</Button>{/if}
        {#if !base?.error}
          <Button size="sm" loading={catalogs.loading} onclick={reloadModels}>{#if !catalogs.loading}<RefreshCw size={16} aria-hidden="true" />{/if}{catalogs.loading ? 'Lecture des modèles…' : 'Actualiser les modèles'}</Button>
        {/if}
      </div>
    </div>
    {#if base?.error}
      <Notice tone="warning" title="Liste des modèles indisponible">
        <p>{name} · {base.error}</p>
        <p>Tes choix sont conservés.</p>
        {#snippet aside()}
          <Button size="sm" loading={catalogs.loading} onclick={reloadModels}>{#if !catalogs.loading}<RefreshCw size={16} aria-hidden="true" />{/if}Réessayer</Button>
        {/snippet}
      </Notice>
    {:else}
      <div class="grid grid-cols-3 items-start gap-4">
        {#each steps as [key, title] (key)}
          {const saved = $derived(choice(key))}
          {const models = $derived(base?.catalog?.models ?? [])}
          {const entry = $derived(catalogs.get(saved.model))}
          {const efforts = $derived(entry?.catalog?.efforts ?? [])}
          {const missing = $derived(base?.catalog && (saved.model ? !models.some(m => m.value === saved.model) : !base.catalog.model))}
          {const lost = $derived(entry?.catalog && saved.effort && !efforts.includes(saved.effort))}
          <div class="grid min-w-0 gap-3">
            <h3 class={label}>{title}</h3>
            <label class="{label} min-w-0">Modèle <span class="sr-only">pour {title}</span>
              <select class="{field} min-w-0 truncate font-normal" value={saved.model}
                aria-describedby={!models.length && !saved.model?`model-${key}`:undefined} disabled={!models.length && !saved.model}
                onchange={(e) => choisir(key, e.currentTarget.value)}>
                <option value="">Automatique{automatic ? ' · ' + automatic : ''}</option>
                {#if saved.model && !models.some(m => m.value === saved.model)}
                  <option value={saved.model} disabled>{saved.model}{missing ? ' · indisponible' : ''}</option>
                {/if}
                {#each models as m (m.value)}<option value={m.value}>{m.name}</option>{/each}
              </select>
            </label>
            <label class={label}>Réflexion <span class="sr-only">pour {title}</span>
              <select class="{field} font-normal" value={saved.effort} aria-describedby={!efforts.length && !saved.effort?`effort-${key}`:undefined} disabled={!efforts.length && !saved.effort}
                onchange={(e) => choisir(key, saved.model, e.currentTarget.value)}>
                <option value="">{entry?.catalog && !efforts.length ? 'Gérée par le modèle' : 'Automatique'}</option>
                {#if saved.effort && !efforts.includes(saved.effort)}
                  <option value={saved.effort} disabled>{effortNames[saved.effort] ?? saved.effort}{lost ? ' · indisponible' : ''}</option>
                {/if}
                {#each efforts as level (level)}<option value={level}>{effortNames[level] ?? level}</option>{/each}
              </select>
            </label>
            {#if !models.length && !saved.model}
              <p id="model-{key}" class={hint}>Lecture des modèles en cours…</p>
            {/if}
            {#if !efforts.length && !saved.effort}
              <p id="effort-{key}" class={hint}>{entry?.loading || base?.loading ? 'Lecture des niveaux en cours…' : entry?.error ? 'Niveaux indisponibles. Actualise les modèles.' : 'Le modèle gère lui-même sa réflexion.'}</p>
            {/if}
            {#if missing || lost || entry?.error && saved.model}
              <p class="text-xs text-danger" role="alert">{entry?.error || 'Choix indisponible. Sélectionne une autre option.'}</p>
            {/if}
          </div>
        {/each}
      </div>
      {#if base?.catalog}
        <p class={hint} aria-live="polite">{base.catalog.plan} · {base.catalog.models.length} modèle{base.catalog.models.length > 1 ? 's' : ''}</p>
      {/if}
    {/if}
  </div>
</details>
