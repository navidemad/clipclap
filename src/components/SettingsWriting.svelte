<script lang="ts">
import Brain from '@lucide/svelte/icons/brain';
import Leaf from '@lucide/svelte/icons/leaf';
import Pencil from '@lucide/svelte/icons/pencil';
import Scale from '@lucide/svelte/icons/scale';
import SlidersHorizontal from '@lucide/svelte/icons/sliders-horizontal';
import { untrack } from 'svelte';
import { Catalogs, effortNames } from '@/lib/catalogs.svelte';
import {
  saveSettings as changed,
  choice,
  profiles,
  setChoice,
  settings,
  steps,
  storyWriter,
  writerName,
  writers,
} from '@/lib/settings.svelte';
import Enregistre from './Enregistre.svelte';
import { card, field, hint, label, segment, segmentGroup } from './ui';
import Button from './ui/Button.svelte';
import Notice from './ui/Notice.svelte';

// Le pictogramme dit l’effort : léger, équilibré, réfléchi, ou à régler soi-même.
const pictos = { eco: Leaf, balanced: Scale, quality: Brain, custom: SlidersHorizontal };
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
  if (custom && writer) untrack(() => catalogs.load());
  return () => catalogs.clear();
});
</script>

<section class="{card} grid gap-bloc" aria-labelledby="tWriters">
  <div class="flex items-baseline gap-3">
    <h2 id="tWriters" class="flex items-center gap-2 text-lg font-semibold"><Pencil size={20} class="shrink-0 text-link" aria-hidden="true" />IA pour l’écriture</h2>
    <Enregistre section="writers" texte="Réglages enregistrés" />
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
        {const Picto = $derived(pictos[key])}
        <button type="button" class="{segment} inline-flex items-center gap-1" aria-pressed={settings.profile === key} onclick={() => {
          settings.profile = key;
          changed('writers');
        }}><Picto size={14} aria-hidden="true" />{profiles[key]}</button>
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
