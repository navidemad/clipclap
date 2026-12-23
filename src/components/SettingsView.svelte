<script lang="ts">
import Check from '@lucide/svelte/icons/check';
import ChevronDown from '@lucide/svelte/icons/chevron-down';
import FolderOpen from '@lucide/svelte/icons/folder-open';
import { untrack } from 'svelte';
import { Catalogs, effortNames } from '@/lib/catalogs.svelte';
import { exampleDir } from '@/lib/platform';
import { production } from '@/lib/production.svelte';
import {
  saveSettings as changed,
  choice,
  confirmation,
  definitionsWan,
  moteursVideo,
  profiles,
  setChoice,
  settings,
  steps,
  storyWriter,
  writerName,
  writers,
} from '@/lib/settings.svelte';
import { siteName } from '@/lib/tabs';
import { safe } from '@/lib/util';
import DelayFields from './DelayFields.svelte';
import { card, field, hint, label, segment, segmentGroup } from './ui';
import Button from './ui/Button.svelte';
import Notice from './ui/Notice.svelte';
import Switch from './ui/Switch.svelte';

let { files }: { files: boolean } = $props();
const profileKeys = Object.keys(profiles) as (keyof typeof profiles)[];
const writer = $derived(storyWriter());
const name = $derived(writerName(writer));
const descriptions = $derived({
  eco: 'Réflexion faible à chaque étape pour ménager ton quota.',
  balanced: 'Réflexion moyenne pour adapter et rédiger, faible pour les modifications.',
  quality: 'Réflexion élevée à chaque étape. Les réponses peuvent prendre plus de temps et consommer plus de quota.',
  custom: `Choisis parmi les options de ton compte ${name}. En automatique, la réflexion suit le profil Équilibré.`,
});
const catalogs = new Catalogs();
const base = $derived(catalogs.get());
const automatic = $derived(base?.catalog?.models.find((m) => m.value === base.catalog?.model)?.name ?? base?.catalog?.model);
function reloadModels() {
  catalogs.clear();
  catalogs.load();
}
const custom = $derived(settings.profile === 'custom');
$effect(() => {
  // Changer d’IA vide la liste : les modèles de l’une n’existent pas chez l’autre.
  if (!files && custom && writer) untrack(() => catalogs.load());
  return () => catalogs.clear();
});
const path = $derived(`${production.outDir?.name ?? `Téléchargements/${safe(settings.folder)}`}/${production.folder || '<titre du film>'}`);
</script>

{#snippet ok(section: string)}
  <span class="text-sm font-semibold text-success fade {confirmation.saved === section ? 'opacity-100' : 'opacity-0'}" aria-live="polite"
    >{#if confirmation.saved === section}{section === 'writers' ? 'Réglages enregistrés' : 'Enregistré'} <Check size={16} class="inline" aria-hidden="true" />{/if}</span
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

  {#if files}
  <section class="{card} grid gap-4" aria-labelledby="tOut">
    <h2 id="tOut" class="text-lg font-semibold">Dossier des films</h2>
    <label class={label} for="projectPath">{production.folder?'Chemin du film ouvert':'Exemple de chemin pour un film'}</label>
    <div class="flex items-center gap-3">
      <input id="projectPath" readonly title={path} value={path}
        class="{field} min-w-0 flex-1 truncate font-mono text-xs" />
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
  </section>

  {:else}
  <section class="{card} grid gap-3" aria-labelledby="tWriters">
    <div class="flex items-baseline gap-3">
      <h2 id="tWriters" class="text-lg font-semibold">IA pour l’écriture</h2>
      {@render ok('writers')}
    </div>
    <div class="{segmentGroup} justify-self-start" role="group" aria-label="IA qui écrit l’histoire">
      {#each writers as key (key)}
        <button type="button" class={segment} aria-pressed={writer === key} onclick={() => {
          settings.writer = key;
          changed('writers');
        }}>{writerName(key)}</button>
      {/each}
    </div>
    <p class={hint} aria-live="polite">{name} adapte la vidéo, retravaille ta proposition et rédige le scénario. Il reçoit la transcription, les images cochées et les échanges précédents.
      {#if writer === 'claude'}Il te faut un abonnement Claude, à connecter dans Comptes. ChatGPT crée toujours les images et garde les traductions, les corrections et le Radar.{:else}ChatGPT crée aussi les images.{/if}</p>
    <div class="flex items-center justify-between gap-3">
      <div class={segmentGroup} role="group" aria-label="Profil d’écriture">
        {#each profileKeys as key (key)}
          <button type="button" class={segment} aria-pressed={settings.profile === key} onclick={() => {
            settings.profile = key;
            changed('writers');
          }}>{profiles[key]}</button>
        {/each}
      </div>
      {#if custom && !base?.error}
        <Button size="sm" loading={catalogs.loading} onclick={reloadModels}>
          {catalogs.loading ? 'Lecture des modèles…' : 'Actualiser les modèles'}
        </Button>
      {/if}
    </div>
    <p class={hint} aria-live="polite">{descriptions[settings.profile]}</p>
    {#if custom && base?.error}
      <Notice tone="warning" title="Liste des modèles indisponible">
        <p>{name} · {base.error}</p>
        <p>Tes choix sont conservés.</p>
        {#snippet aside()}
          <Button size="sm" loading={catalogs.loading} onclick={reloadModels}>Réessayer</Button>
        {/snippet}
      </Notice>
    {/if}
    {#if custom && !base?.error}
      <div class="grid grid-cols-3 items-start gap-4">
        {#each steps as [key, title] (key)}
          {@const saved = choice(key)}
          {@const models = base?.catalog?.models ?? []}
          {@const entry = catalogs.get(saved.model)}
          {@const efforts = entry?.catalog?.efforts ?? []}
          {@const missing = base?.catalog && (saved.model ? !models.some(m => m.value === saved.model) : !base.catalog.model)}
          {@const lost = entry?.catalog && saved.effort && !efforts.includes(saved.effort)}
          <div class="grid min-w-0 gap-3">
            <h3 class={label}>{title}</h3>
            <label class="{label} min-w-0">Modèle <span class="sr-only">pour {title}</span>
              <select class="{field} min-w-0 truncate font-normal" value={saved.model}
                aria-describedby={!models.length && !saved.model?`model-${key}`:undefined} disabled={!models.length && !saved.model}
                onchange={(e) => { setChoice(key, e.currentTarget.value); catalogs.load(); changed('writers'); }}>
                <option value="">Automatique{automatic ? ' · ' + automatic : ''}</option>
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
          </div>
        {/each}
      </div>
      {#if base?.catalog}
        <p class={hint} aria-live="polite">{base.catalog.plan} · {base.catalog.models.length} modèle{base.catalog.models.length > 1 ? 's' : ''}</p>
      {/if}
    {/if}
  </section>

  <section class="{card} grid gap-4" aria-labelledby="tRun">
    <div class="flex items-baseline gap-3">
      <h2 id="tRun" class="text-lg font-semibold">Vidéos et délais</h2>
      {@render ok('run')}
    </div>
    <h3 id="tMoteur" class={label}>Moteur des prochaines vidéos</h3>
    <div class="{segmentGroup} justify-self-start" role="group" aria-labelledby="tMoteur">
      {#each moteursVideo as key (key)}
        <button type="button" class={segment} aria-pressed={settings.moteurVideo === key} onclick={() => {
          settings.moteurVideo = key;
          changed('run');
        }}>{siteName(key)}</button>
      {/each}
    </div>
    <p class={hint} aria-live="polite">{#if settings.moteurVideo === 'grok'}Grok est compris dans ton abonnement. Happy Wan et Magi 2 sont payants à la seconde, avec un compte Higgsfield.
      {:else}{settings.moteurVideo === 'magi' ? '! Higgsfield réserve Magi 2 aux comptes Enterprise. ' : ''}{siteName(settings.moteurVideo)} est payant à la seconde sur ton compte Higgsfield. Le prix s’affiche avant chaque lancement. Ajoute ta clé dans Réglages → Comptes, puis écris un prompt par scène dans ton film. Il reçoit toujours les planches. Une vidéo déjà demandée garde son moteur.{/if}</p>
    {#if settings.moteurVideo === 'wan'}
      <h3 id="tDefinition" class={label}>Définition d’Happy Wan</h3>
      <div class="{segmentGroup} justify-self-start" role="group" aria-labelledby="tDefinition">
        {#each definitionsWan as key (key)}
          <button type="button" class={segment} aria-pressed={settings.definitionWan === key} onclick={() => {
            settings.definitionWan = key;
            changed('run');
          }}>{key}</button>
        {/each}
      </div>
      <p class={hint} aria-live="polite">{settings.definitionWan === '480p' ? 'Pour tes essais : environ deux fois moins cher, mais image moins nette. Repasse en 720p pour les vidéos à publier.' : 'La taille de ton film monté. Choisis 480p pour payer moins pendant tes essais.'}</p>
    {/if}
    <DelayFields />
    <p class={hint}>Si la vidéo tarde, récupère le résultat avant de la redemander.</p>
    <div class="border-t border-border-subtle pt-3">
      <Switch label="Joindre les planches des personnages à Grok"
        description="Ces images aident Grok à garder les mêmes visages d’une scène à l’autre."
        bind:checked={settings.botRefs} onchange={() => changed('run')} />
    </div>
    <Switch label="Joindre une image de raccord à Grok"
      description="Le Studio extrait une image de la scène liée ou reprend son image de départ. Seule cette image sert au raccord, sans le son du clip.{settings.moteurVideo === 'grok' ? '' : ` Ce choix vaut aussi pour ${siteName(settings.moteurVideo)}.`}"
      bind:checked={settings.continuity} onchange={() => changed('run')} />
  </section>

  <details class="{card} group" aria-labelledby="tAdv">
    <summary class="flex w-full cursor-pointer list-none items-center gap-3 [&::-webkit-details-marker]:hidden">
      <h2 id="tAdv" class="text-lg font-semibold">Avancé</h2>
      <span class="grow text-sm text-fg-muted">Message envoyé à Grok</span>
      <ChevronDown size={18} aria-hidden="true" class="text-fg-muted move group-open:rotate-180" />
    </summary>
    <div class="mt-4 grid gap-6">
      <section class="grid gap-3" aria-labelledby="tGrok">
        <div class="flex items-baseline gap-3">
          <h3 id="tGrok" class="font-semibold">Grok</h3>
          {@render ok('grok')}
        </div>
        <div class="grid gap-1.5">
          <label class={label} for="grokMessage">Message envoyé à Grok pour chaque scène</label>
          <textarea id="grokMessage" aria-describedby="grokHelp" rows="3" class="{field} text-xs" bind:value={settings.botTemplate} onchange={() => changed('grok')}></textarea>
          <span id="grokHelp" class={hint}
            >Garde {'{prompt}'} seul pour envoyer le texte de chaque scène tel quel. Grok reçoit déjà la durée et les images séparément.
            Tu peux ajouter tes propres consignes avec {'{duree}'} pour la durée et {'{scene}'} pour le numéro de scène.</span>
        </div>
      </section>
      <p class={hint}>Pour qui développe le Studio : <a class="text-link underline" href="/kit.html" target="_blank" rel="noopener noreferrer">ouvrir le Kit UI</a> dans une nouvelle fenêtre.</p>
    </div>
  </details>
  {/if}
</div>
