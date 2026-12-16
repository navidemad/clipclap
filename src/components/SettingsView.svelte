<script lang="ts">
import Check from '@lucide/svelte/icons/check';
import ChevronDown from '@lucide/svelte/icons/chevron-down';
import FolderOpen from '@lucide/svelte/icons/folder-open';
import { onMount } from 'svelte';
import { Catalogs, effortNames } from '@/lib/catalogs.svelte';
import { exampleDir } from '@/lib/platform';
import { production } from '@/lib/production.svelte';
import {
  saveSettings as changed,
  choice,
  confirmation,
  profiles,
  selectedWriter,
  setChoice,
  settings,
  steps,
  usesWriter,
} from '@/lib/settings.svelte';
import { safe } from '@/lib/util';
import { card, field, hint, label, segment, segmentGroup } from './ui';
import Button from './ui/Button.svelte';
import Notice from './ui/Notice.svelte';
import Switch from './ui/Switch.svelte';

const profileKeys = Object.keys(profiles) as (keyof typeof profiles)[];
const writers = ['claude', 'chatgpt'] as const;
const descriptions = {
  eco: 'Réflexion faible à chaque étape pour ménager ton quota.',
  balanced: 'Réflexion moyenne pour adapter et rédiger, faible pour les modifications.',
  quality: 'Réflexion élevée à chaque étape. Les réponses peuvent prendre plus de temps et consommer plus de quota.',
  custom: 'Choisis parmi les options de tes comptes. En automatique, la réflexion suit le profil Équilibré.',
};
const catalogs = new Catalogs();
const failures = $derived(writers.filter((w) => usesWriter(w) && catalogs.get(w)?.error));
function reloadModels() {
  catalogs.clear();
  catalogs.load();
}
const custom = $derived(settings.profile === 'custom');
onMount(() => {
  if (custom) catalogs.load();
  return () => catalogs.clear();
});
const path = $derived(`${production.outDir?.name ?? `Téléchargements/${safe(settings.folder)}`}/${production.folder || '<titre du film>'}`);
</script>

{#snippet ok(section: string)}
  <span class="text-sm font-semibold text-success fade {confirmation.saved === section ? 'opacity-100' : 'opacity-0'}" aria-live="polite"
    >{#if confirmation.saved === section}{section === 'writers' ? 'Profil enregistré' : 'Enregistré'} <Check size={16} class="inline" aria-hidden="true" />{/if}</span
  >
{/snippet}

<div class="grid gap-5">
  <p class="text-fg-muted">Le studio enregistre tes réglages sur cet ordinateur.</p>
  {#if confirmation.failed}
    <Notice tone="danger">
      <p>Réglages non enregistrés. Vérifie l’espace libre puis réessaie.</p>
      {#snippet aside()}<Button size="sm" onclick={() => changed(confirmation.failed)}>Réessayer</Button>{/snippet}
    </Notice>
  {/if}

  <section class="{card} grid gap-3" aria-labelledby="tWriters">
    <div class="flex items-baseline gap-3">
      <h2 id="tWriters" class="text-lg font-semibold">IA pour l’écriture</h2>
      {@render ok('writers')}
    </div>
    <div class="flex items-center justify-between gap-3">
      <div class={segmentGroup} role="group" aria-label="Profil d’écriture">
        {#each profileKeys as key (key)}
          <button type="button" class={segment} aria-pressed={settings.profile === key} onclick={() => {
            settings.profile = key;
            if (custom) catalogs.load();
            else catalogs.clear();
            changed('writers');
          }}>{profiles[key]}</button>
        {/each}
      </div>
      {#if custom && !failures.length}
        <Button size="sm" loading={catalogs.loading} onclick={reloadModels}>
          {catalogs.loading ? 'Lecture des modèles…' : 'Actualiser les modèles'}
        </Button>
      {/if}
    </div>
    <p class={hint} aria-live="polite">{descriptions[settings.profile]}</p>
    {#if custom && failures.length}
      <Notice tone="danger" title="Liste des modèles indisponible">
        {#each failures as writer (writer)}
          <p>{writer==='claude'?'Claude Code':'Codex'} · {catalogs.get(writer)?.error}</p>
        {/each}
        <p>Tes choix sont conservés. Réessaie pour modifier le modèle et la réflexion.</p>
        {#snippet aside()}
          <Button size="sm" loading={catalogs.loading} onclick={reloadModels}>Réessayer</Button>
        {/snippet}
      </Notice>
    {/if}
    <div class="grid grid-cols-3 items-start gap-4">
      {#each steps as [key, title] (key)}
        {@const writer = selectedWriter(key)}
        {@const saved = choice(key)}
        {@const base = catalogs.get(writer)}
        {@const models = base?.catalog?.models ?? []}
        {@const entry = catalogs.get(writer, saved.model)}
        {@const efforts = entry?.catalog?.efforts ?? []}
        {@const missing = base?.catalog && (saved.model ? !models.some(m => m.value === saved.model) : !base.catalog.model)}
        {@const lost = entry?.catalog && saved.effort && !efforts.includes(saved.effort)}
        <div class="grid min-w-0 gap-3">
          <label class={label}>{title}
            <select class="{field} font-normal" bind:value={settings[key]} onchange={() => {
              production.resetWriterChecks();
              if (custom) catalogs.load();
              changed('writers');
            }}>
              {#if key === 'changeWriter'}<option value="same">Comme l’adaptation</option>{/if}
              <option value="claude">Claude (Claude Code)</option>
              <option value="chatgpt">ChatGPT (Codex)</option>
            </select>
          </label>
          {#if custom && !base?.error}
            <label class="{label} min-w-0">Modèle <span class="sr-only">pour {title}</span>
              <select class="{field} min-w-0 truncate font-normal" value={saved.model}
                aria-describedby={!models.length && !saved.model?`model-${key}`:undefined} disabled={!models.length && !saved.model}
                onchange={(e) => { setChoice(key, e.currentTarget.value); catalogs.load(); changed('writers'); }}>
                <option value="">Automatique{base?.catalog?.model ? ' · ' + base.catalog.model : ''}</option>
                {#if saved.model && !models.some(m => m.value === saved.model)}
                  <option value={saved.model} disabled>{saved.model}{missing ? ' · indisponible' : ''}</option>
                {/if}
                {#each models as m (m.value)}<option value={m.value}>{m.name}</option>{/each}
              </select>
            </label>
            <label class={label}>Réflexion <span class="sr-only">pour {title}</span>
              <select class="{field} font-normal" value={saved.effort} aria-describedby={!efforts.length && !saved.effort?`effort-${key}`:undefined} disabled={!efforts.length && !saved.effort}
                onchange={(e) => { setChoice(key, saved.model, e.currentTarget.value); changed('writers'); }}>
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
          {/if}
        </div>
      {/each}
    </div>
    {#if custom}
      <div class="flex flex-wrap gap-x-5 gap-y-1" aria-live="polite">
        {#each writers as writer (writer)}
          {@const base = catalogs.get(writer)}
          {#if usesWriter(writer) && base?.catalog}
            <p class={hint}>{base.catalog.plan} · {base.catalog.models.length} modèle{base.catalog.models.length > 1 ? 's' : ''}</p>
          {/if}
        {/each}
      </div>
    {/if}
    <p class={hint}>Chaque IA choisie reçoit la transcription, les images cochées et les échanges précédents. Codex crée les images du film.</p>
    {#if !usesWriter('claude')}
      <p class={hint}>Tu peux travailler sans compte Claude.</p>
    {/if}
  </section>

  <section class="{card} grid gap-4" aria-labelledby="tOut">
    <h2 id="tOut" class="text-lg font-semibold">Dossier des films</h2>
    <label class={label} for="projectPath">{production.folder?'Chemin du film ouvert':'Exemple de chemin pour un film'}</label>
    <div class="flex items-center gap-3">
      <input id="projectPath" readonly aria-label="Chemin du film" title={path} value={path}
        class="min-w-0 flex-1 truncate rounded-control border border-border-subtle bg-input px-3 py-2 font-mono text-xs" />
      <Button variant="secondary" size="sm" title="Par exemple, {exampleDir()}" onclick={() => production.chooseOutDir()}>
        <FolderOpen size={16} aria-hidden="true" />Choisir un dossier
      </Button>
    </div>
    <div class="flex items-center justify-between gap-3">
      <p class={hint}>Le studio crée un sous-dossier par film.
        {#if production.outDir && !production.outDir.id}Choisis à nouveau ce dossier pour autoriser le Studio à y écrire.{/if}</p>
      {#if production.outDir}
        <Button variant="ghost" size="sm" onclick={() => production.clearOutDir()}>Revenir à Téléchargements</Button>
      {/if}
    </div>
  </section>

  <section class="{card} grid gap-4" aria-labelledby="tRun">
    <div class="flex items-baseline gap-3">
      <h2 id="tRun" class="text-lg font-semibold">Vidéos et délais</h2>
      {@render ok('run')}
    </div>
    <div class="grid grid-cols-2 gap-4">
      <label class={label}
        >Délai par image <span class="sr-only">en minutes</span>
        <span class="relative">
          <input id="delay-image" type="number" min="1" max="30" class="{field} pr-12 font-normal" bind:value={settings.imgTimeout} onchange={() => changed('run')} />
          <span aria-hidden="true" class="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs font-normal text-fg-subtle">min</span>
        </span>
      </label>
      <label class={label}
        >Délai par vidéo <span class="sr-only">en minutes</span>
        <span class="relative">
          <input id="delay-video" type="number" min="2" max="60" class="{field} pr-12 font-normal" bind:value={settings.botTimeout} onchange={() => changed('run')} />
          <span aria-hidden="true" class="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs font-normal text-fg-subtle">min</span>
        </span>
      </label>
    </div>
    <p class={hint}>Si la vidéo tarde, recherche la copie locale avant de la redemander.</p>
    <div class="border-t border-border-subtle pt-3">
      <Switch label="Joindre les planches des personnages à Grok"
        description="Ces images aident Grok à garder les mêmes visages d’une scène à l’autre."
        bind:checked={settings.botRefs} onchange={() => changed('run')} />
    </div>
    <Switch label="Joindre une image de raccord à Grok"
      description="Le Studio extrait une image de la scène liée ou reprend son image de départ. Seule cette image sert au raccord, sans le son du clip."
      bind:checked={settings.continuity} onchange={() => changed('run')} />
  </section>

  <details class="{card} group" aria-labelledby="tAdv">
    <summary class="flex w-full cursor-pointer list-none items-center gap-3 [&::-webkit-details-marker]:hidden">
      <h2 id="tAdv" class="text-lg font-semibold">Avancé</h2>
      <span class="grow text-sm text-fg-muted">Message envoyé à Grok et dossier des téléchargements</span>
      <ChevronDown size={18} aria-hidden="true" class="text-fg-muted move group-open:rotate-180" />
    </summary>
    <div class="mt-4 grid gap-6">
      <section class="grid gap-3" aria-labelledby="tGrok">
        <div class="flex items-baseline gap-3">
          <h3 id="tGrok" class="font-semibold">Grok Build</h3>
          {@render ok('grok')}
        </div>
        <label class={label}
          >Message envoyé à Grok pour chaque scène
          <textarea rows="3" class="{field} font-normal" bind:value={settings.botTemplate} onchange={() => changed('grok')}></textarea>
          <span class={hint}
            >{'{prompt}'} = consigne vidéo du scénario, {'{duree}'} = durée, {'{scene}'} = numéro de scène. Par défaut : « Scène {'{scene}'} — durée {'{duree}'} s »
            puis la consigne, pour que Grok connaisse la durée.</span
          >
        </label>
      </section>
      <section class="grid gap-3" aria-labelledby="tTech">
        <div class="flex items-baseline gap-3">
          <h3 id="tTech" class="font-semibold">Téléchargements</h3>
          {@render ok('tech')}
        </div>
        <div class="grid grid-cols-2 gap-4">
          <label class={label}
            >Dossier dans Téléchargements (si aucun dossier choisi)
            <input type="text" class="{field} font-mono font-normal" bind:value={settings.folder} onchange={() => changed('tech')} />
          </label>
        </div>
      </section>
      <p class={hint}>Pour qui développe le Studio : <a class="text-link underline" href="/kit.html" target="_blank" rel="noopener noreferrer">ouvrir le Kit UI</a> dans une nouvelle fenêtre.</p>
    </div>
  </details>
</div>
