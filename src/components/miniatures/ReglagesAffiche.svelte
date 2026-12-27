<script lang="ts">
import type { AtelierFilm } from '@/lib/atelier.svelte';
import { production } from '@/lib/production.svelte';
import GenerationDialog from '../GenerationDialog.svelte';
import { card, field, label } from '../ui';
import Button from '../ui/Button.svelte';
import Switch from '../ui/Switch.svelte';
import IdeeAffiche from './IdeeAffiche.svelte';
import Numerotation from './Numerotation.svelte';
import Personnages from './Personnages.svelte';

// Ce que ChatGPT dessinera à la prochaine version. Chaque réglage s’enregistre seul, rien ne part sans un clic.
let { atelier, verrou }: { atelier: AtelierFilm; verrou?: string } = $props();
const mini = $derived(production.producer('mini'));
const choix = $derived(production.propositions.length > 0);
const serie = $derived(production.state.affiche);
const suite = $derived(!!serie && atelier.reprendre);
const pret = $derived(!!production.ready.mini);
const planches = $derived(
  production.jobs
    .filter((j) => j.group === 'char')
    .map((j) => ({ out: j.out, name: j.name, url: production.ready[j.out] ? production.urls[j.out] : undefined })),
);
const bloque = $derived(verrou ?? (mini && production.blockedJob(mini)));
let confirmation = $state<GenerationDialog>();
async function dessiner() {
  if (!(await atelier.garder())) return;
  if (pret) confirmation?.open();
  else void production.runOne('mini');
}
async function ajouter() {
  if (await atelier.garder(true)) atelier.message = 'Miniature ajoutée au film. Rien n’est encore dessiné.';
}
</script>

<form class="{card} grid min-h-0 grid-rows-[minmax(0,1fr)_auto] gap-bloc" aria-label="Réglages de la miniature" oninput={() => atelier.changer()} onsubmit={(e) => e.preventDefault()}>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex (défilement clavier) -->
  <div class="-mx-2 min-h-0 overflow-y-auto px-2 pb-1" role="region" aria-label="Réglages" tabindex="0">
    <fieldset disabled={!!verrou} title={verrou} class="grid min-w-0 gap-sections">
      {#if serie}
        <Switch label="Garder l’affiche de la série" description="Même image et même titre, avec le nouveau numéro. Désactive pour inventer une autre affiche." bind:checked={atelier.reprendre}
          onchange={(garder) => { if (garder) atelier.cover.title = serie; atelier.changer(); }} />
      {/if}
      <Numerotation {atelier} fige={suite} />
      {#if !suite}<IdeeAffiche {atelier} {choix} />{/if}
      {#if planches.length}<Personnages {atelier} {planches} />{/if}
      <label class={label}>{suite ? 'Ce qui change sur l’affiche' : 'Moment à illustrer'}
        <textarea class="{field} text-sm font-normal" rows="3" placeholder={suite ? 'Un détail : une expression, un objet, une lumière. Laisse vide pour changer seulement le numéro.' : 'Décris l’action, l’émotion et l’objet qui intrigue.'} bind:value={atelier.moment}></textarea>
      </label>
    </fieldset>
  </div>
  <div class="grid gap-2 border-t border-border-subtle pt-bloc">
    <div class="grid gap-1 empty:hidden" aria-live="polite">
      {#if atelier.erreur || (atelier.modifie && atelier.cover.title.trim() && atelier.invalide)}<p class="text-sm text-danger" role="alert">{atelier.erreur || atelier.invalide}</p>
      {:else if atelier.message}<p class="text-sm text-success">{atelier.message}</p>{/if}
    </div>
    {#if !mini}
      <Button id="action-mini" variant="primary" class="w-full" disabled={!!verrou} title={verrou} onclick={ajouter}>Ajouter la miniature au film</Button>
      <p class="text-xs text-fg-muted">Rien ne part chez ChatGPT avant que tu demandes l’affiche.</p>
    {:else if choix}
      <p class="text-xs text-fg-muted">Tes réglages valent pour la prochaine version de chaque proposition.</p>
    {:else}
      {#if !verrou}<Button id="action-mini" variant="primary" class="w-full" disabled={!!bloque} title={bloque || undefined} onclick={dessiner}>{pret ? 'Dessiner une nouvelle version' : 'Dessiner l’affiche'}</Button>{/if}
      <p class="text-xs text-fg-muted">{bloque || `1 génération sur ChatGPT, comptée dans ton abonnement.${pret ? ' La version actuelle est gardée.' : ''}`}</p>
      <GenerationDialog bind:this={confirmation} label={mini.label} video={false} pending={false} ready={pret} suite={production.suites(mini)} onconfirm={() => production.runOne('mini')} />
    {/if}
  </div>
</form>
