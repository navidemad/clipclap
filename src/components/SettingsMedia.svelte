<script lang="ts">
import ChevronDown from '@lucide/svelte/icons/chevron-down';
import CircleDollarSign from '@lucide/svelte/icons/circle-dollar-sign';
import Clapperboard from '@lucide/svelte/icons/clapperboard';
import SlidersHorizontal from '@lucide/svelte/icons/sliders-horizontal';
import Timer from '@lucide/svelte/icons/timer';
import { saveSettings as changed, definitionsWan, moteursVideo, scenesLongues, settings } from '@/lib/settings.svelte';
import { estHiggsfield, siteName } from '@/lib/tabs';
import DelayFields from './DelayFields.svelte';
import Enregistre from './Enregistre.svelte';
import { card, field, hint, label, segment, segmentGroup } from './ui';
import Switch from './ui/Switch.svelte';
</script>

<section class="{card} grid gap-bloc" aria-labelledby="tRun">
  <div class="flex items-baseline gap-3">
    <h2 id="tRun" class="flex items-center gap-2 text-lg font-semibold"><Clapperboard size={20} class="shrink-0 text-link" aria-hidden="true" />Création des vidéos</h2>
    <Enregistre section="run" />
  </div>
  <h3 id="tMoteur" class={label}>Moteur des prochaines vidéos</h3>
  <div class="{segmentGroup} justify-self-start" role="group" aria-labelledby="tMoteur">
    {#each moteursVideo as key (key)}
      <button type="button" class="{segment} inline-flex items-center gap-1" aria-pressed={settings.moteurVideo === key} onclick={() => {
        settings.moteurVideo = key;
        changed('run');
      }}>{siteName(key)}{#if estHiggsfield(key)}<CircleDollarSign size={14} aria-hidden="true" />{/if}</button>
    {/each}
  </div>
  <p class={hint} aria-live="polite">{#if settings.moteurVideo === 'grok'}Grok est compris dans ton abonnement. Happy Wan et Magi 2 sont payants à la seconde, avec un compte Higgsfield.
    {:else}{settings.moteurVideo === 'magi' ? '! Higgsfield réserve Magi 2 aux comptes Enterprise. ' : ''}{siteName(settings.moteurVideo)} est payant à la seconde sur ton compte Higgsfield. Le prix s’affiche avant chaque lancement. Ajoute ta clé dans Comptes, puis écris un prompt par scène dans ton film. Il reçoit toujours les planches. Une vidéo déjà demandée garde son moteur.{/if}</p>
  {#if scenesLongues()}<p class={hint}>Tes prochains scénarios auront moins de scènes, plus longues. Ceux déjà commencés ne changent pas.</p>{/if}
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
  <div class="grid gap-4 border-t border-border-subtle pt-3">
    <!-- Happy Wan et Magi 2 reçoivent toujours les planches : ce choix n’a d’effet que sur Grok. -->
    {#if settings.moteurVideo === 'grok'}
      <Switch label="Joindre les planches des personnages à Grok"
        description="Ces images aident Grok à garder les mêmes visages d’une scène à l’autre."
        bind:checked={settings.botRefs} onchange={() => changed('run')} />
    {/if}
    <Switch label="Joindre une image de raccord à {siteName(settings.moteurVideo)}"
      description="ClipClap extrait une image de la scène liée ou reprend son image de départ. Seule cette image sert au raccord, sans le son du clip."
      bind:checked={settings.continuity} onchange={() => changed('run')} />
  </div>
</section>

<section class="{card} grid gap-bloc" aria-labelledby="tDelais">
  <div class="flex items-baseline gap-3">
    <h2 id="tDelais" class="flex items-center gap-2 text-lg font-semibold"><Timer size={20} class="shrink-0 text-link" aria-hidden="true" />Délais d’attente</h2>
    <Enregistre section="delais" />
  </div>
  <DelayFields />
  <p class={hint}>Si une image ou une vidéo tarde, récupère le résultat avant de la redemander.</p>
</section>

{#if settings.moteurVideo === 'grok'}
<details class="{card} group" aria-labelledby="tAdv">
  <summary class="flex w-full cursor-pointer list-none items-center gap-3 [&::-webkit-details-marker]:hidden">
    <h2 id="tAdv" class="flex items-center gap-2 text-lg font-semibold"><SlidersHorizontal size={20} class="shrink-0 text-link" aria-hidden="true" />Avancé</h2>
    <span class="grow text-sm text-fg-muted">Message envoyé à Grok</span>
    <Enregistre section="grok" />
    <ChevronDown size={18} aria-hidden="true" class="text-fg-muted move group-open:rotate-180" />
  </summary>
  <div class="mt-bloc grid gap-1">
    <label class={label} for="grokMessage">Message envoyé à Grok pour chaque scène</label>
    <textarea id="grokMessage" aria-describedby="grokHelp" rows="3" class="{field} text-xs" bind:value={settings.botTemplate} onchange={() => changed('grok')}></textarea>
    <span id="grokHelp" class={hint}
      >Garde {'{prompt}'} seul pour envoyer le texte de chaque scène tel quel. Grok reçoit déjà la durée et les images séparément.
      Tu peux ajouter tes propres consignes avec {'{duree}'} pour la durée et {'{scene}'} pour le numéro de scène.</span>
  </div>
</details>
{/if}
