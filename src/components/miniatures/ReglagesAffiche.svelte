<script lang="ts">
import Plus from '@lucide/svelte/icons/plus';
import Sparkles from '@lucide/svelte/icons/sparkles';
import type { AtelierFilm } from '@/lib/atelier.svelte';
import { imagesIndependantes } from '@/lib/jobOrder';
import { production } from '@/lib/production.svelte';
import { imageBatchLabel } from '@/lib/refs';
import { texteEcrit } from '@/lib/thumbnail';
import GenerationDialog from '../GenerationDialog.svelte';
import { card, field, label } from '../ui';
import Button from '../ui/Button.svelte';
import Switch from '../ui/Switch.svelte';
import IdeeAffiche from './IdeeAffiche.svelte';
import Numerotation from './Numerotation.svelte';
import Personnages from './Personnages.svelte';

// Ce que ChatGPT dessinera à la prochaine version. Chaque réglage s’enregistre seul, rien ne part sans un clic.
let { atelier, verrou, aValider }: { atelier: AtelierFilm; verrou?: string; aValider: boolean } = $props();
const mini = $derived(production.producer('mini'));
const choix = $derived(production.propositions.length > 0);
const serie = $derived(production.state.affiche);
const suite = $derived(!!serie && atelier.reprendre);
const pret = $derived(!!production.ready.mini);
// Une affiche existe déjà : ces réglages ne la décrivent pas, ils préparent la suivante.
const prochaine = $derived(production.jobs.some((j) => j.group === 'mini' && production.ready[j.out]));
const ecrit = $derived(texteEcrit(atelier.cover));
const planches = $derived(
  production.jobs
    .filter((j) => j.group === 'char')
    .map((j) => ({ out: j.out, name: j.name, url: production.ready[j.out] ? production.urls[j.out] : undefined })),
);
const bloque = $derived(verrou ?? (mini && production.blockedJob(mini)));
// La version actuelle reste parmi les autres et le bouton dit ce qu’il compte : un seul clic suffit.
async function dessiner() {
  if (await atelier.garder()) void production.runOne('mini');
}
// Les propositions partent ensemble, celles qui manquent seulement. Plusieurs demandes d’un coup se confirment.
const manquantes = $derived(production.propositions.filter((j) => !production.ready[j.out]));
const lot = $derived(imageBatchLabel(manquantes, production.ready));
const lotBloque = $derived(verrou ?? production.blockedReason(4));
let confirmation = $state<GenerationDialog>();
async function demander() {
  if (await atelier.garder()) confirmation?.open();
}
async function ajouter() {
  if (await atelier.garder(true)) atelier.message = 'Miniature ajoutée au film. Rien n’est encore dessiné.';
}
</script>

<form class="{card} flex min-h-0 flex-col gap-bloc" aria-label="Réglages de la miniature" oninput={() => atelier.changer()} onsubmit={(e) => e.preventDefault()}>
  {#if prochaine}
    <header class="grid gap-1 border-b border-border-subtle pb-bloc [overflow-wrap:anywhere]">
      <h3 class="text-base font-semibold">Prochaine version</h3>
      <p class="text-sm text-fg-muted">{#if atelier.cover.title.trim()}ChatGPT écrira <b class="font-semibold text-fg">{ecrit.titre}</b>{#if ecrit.mention}{' et '}<b class="font-semibold text-fg">{ecrit.mention}</b>{/if}.{:else}Écris le titre à mettre dessus.{/if}</p>
    </header>
  {/if}
  <!-- svelte-ignore a11y_no_noninteractive_tabindex (défilement clavier) -->
  <div class="-mx-2 min-h-0 flex-1 overflow-y-auto px-2 pb-1" role="region" aria-label="Réglages" tabindex="0">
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
      <Button id="action-mini" variant="primary" class="w-full" disabled={!!verrou} title={verrou} onclick={ajouter}><Plus size={16} aria-hidden="true" />Ajouter la miniature au film</Button>
      <p class="text-xs text-fg-muted">Rien ne part chez ChatGPT avant que tu demandes l’affiche.</p>
    {:else if choix}
      {#if manquantes.length}
        <Button id="action-mini" variant="primary" class="w-full" aria-haspopup="dialog" disabled={!!lotBloque} title={lotBloque} onclick={demander}><Sparkles size={16} aria-hidden="true" />{lot}</Button>
        <p class="text-xs text-fg-muted">{lotBloque ?? `${manquantes.length} demande${manquantes.length > 1 ? 's' : ''} ChatGPT, comptée${manquantes.length > 1 ? 's' : ''} dans ton abonnement.`}</p>
        <GenerationDialog bind:this={confirmation} parallele={imagesIndependantes(manquantes)} count={manquantes.length} label={lot} video={false} pending={false} ready={false} onconfirm={(duo) => void production.runStep(4, undefined, duo)} />
      {/if}
      <p class="text-xs text-fg-muted">Tes réglages valent pour la prochaine version de chaque proposition.</p>
    {:else}
      {#if !verrou}<Button id="action-mini" variant={aValider ? 'secondary' : 'primary'} class="w-full" disabled={!!bloque} title={bloque || undefined} onclick={dessiner}><Sparkles size={16} aria-hidden="true" />{pret ? 'Dessiner une nouvelle version' : 'Dessiner l’affiche'}</Button>{/if}
      <p class="text-xs text-fg-muted">{bloque || `1 demande ChatGPT, comptée dans ton abonnement.${pret ? ' La version actuelle est gardée.' : ''}`}</p>
    {/if}
  </div>
</form>
