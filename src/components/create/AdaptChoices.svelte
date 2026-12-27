<script lang="ts">
import { draft } from '@/lib/draft.svelte';
import { reportIssue } from '@/lib/feedback.svelte';
import { catalogue } from '@/lib/musiques';
import { storyWriter, writerSite } from '@/lib/settings.svelte';
import AccountGuide from '../AccountGuide.svelte';
import Adaptation from '../Adaptation.svelte';
import { segment, segmentGroup } from '../ui';
import Button from '../ui/Button.svelte';
import AskButtons from './AskButtons.svelte';
import Regie from './Regie.svelte';

// Les choix d'adaptation et la demande à l'IA : l'action principale de Créer tant qu'il n'y a pas de proposition.
let {
  chat,
  writer,
  writingStatus,
  besideVideo = false,
  choosing,
  head = false,
  onnavigate,
}: {
  /** La demande est portée par l’en-tête d’étape */
  head?: boolean;
  choosing?: boolean;
  onnavigate?: (index: number, target?: string) => void;
  besideVideo?: boolean /** Une proposition existe déjà */;
  chat: boolean;
  writer: string;
  writingStatus: string;
} = $props();
const D = $derived(draft.d);
const original = $derived(D.idea != null);
const dis = $derived(draft.busy);
const canAsk = $derived(draft.canAsk());
const save = () => draft.save().catch(() => reportIssue('Brouillon non enregistré. Vérifie l’espace libre et réessaie.'));
</script>

{#snippet mode()}
<div class="grid justify-items-start gap-2">
  <div role="group" aria-label={original ? 'Comment développer ton idée ?' : 'Comment adapter la vidéo ?'} class={segmentGroup}>
    {#each [false, true] as choice (choice)}
      <button type="button" class={segment} disabled={dis} title={dis ? draft.status : undefined} aria-pressed={!!D.reinvent === choice}
        onclick={() => {draft.d.reinvent = choice; save();}}>
        {original ? (choice ? 'Explorer trois pistes' : 'Développer mon idée') : choice ? 'Réinventer le concept' : 'Adaptation fidèle'}
      </button>
    {/each}
  </div>
  <p class="text-sm text-fg-muted">{original ? (D.reinvent ? 'Choisis une piste avant de détailler les scènes.' : `${writer} propose les personnages et le déroulé de ton histoire.`) : D.reinvent
    ? 'Garde la trame et la chute. Choisis entre trois idées inédites.'
    : 'Garde l’histoire, l’accroche et la chute. Donne un nouveau look aux personnages.'}</p>
  {#if !chat && D.pistesRadar}
    {const son=$derived(catalogue.find(s=>s.id===D.pistesRadar?.musique))}
    <div class="grid gap-1 text-sm wrap-anywhere">
      <p class="font-semibold">Pistes du Radar</p>
      {#each D.pistesRadar.actions as action (action)}<p>{action}</p>{/each}
      {#if son}<p class="text-fg-muted">Suggestion pour TikTok · {son.titre}</p>{/if}
      <div><Button size="sm" variant="ghost" disabled={dis} title={dis?draft.status:undefined} onclick={()=>{delete draft.d.pistesRadar; save();}}>Retirer les pistes du Radar</Button></div>
    </div>
  {/if}
  {#if !chat}<Regie/>{/if}
</div>
{/snippet}
{#if !besideVideo}{@render mode()}{/if}
<Adaptation {choosing} {onnavigate} besideVideo={besideVideo ? mode : undefined} bind:styleId={draft.d.styleId} bind:ctype={draft.d.ctype} bind:options={draft.d.options} bind:cible={draft.d.cible}
  bind:changes={draft.d.changes} busy={dis ? draft.status : undefined} onchange={save}>
  {#snippet actions()}
    {#if chat}
      <p class="text-xs text-fg-muted">Pour appliquer ces choix à une nouvelle proposition, clique sur « Recommencer avec {writer} ».</p>
    {/if}
    <!-- Quand l’en-tête d’étape porte la demande, la carte ne la répète pas. -->
    {#if !head}
      {#if canAsk && !dis && !chat}<AccountGuide writing site={writerSite(storyWriter())} target="askAdaptation" />{/if}
      <AskButtons {chat} {writer} {writingStatus} withStyle={besideVideo && !choosing} />
    {/if}
    {#if !canAsk && !dis}
      <p class="text-xs text-fg-muted">{original ? 'Décris ton idée pour commencer.' : D.frames.length ? 'Coche les images à envoyer ou ajoute la transcription.' : 'Ajoute la vidéo ou sa transcription pour demander une adaptation.'}</p>
    {/if}
  {/snippet}
</Adaptation>
