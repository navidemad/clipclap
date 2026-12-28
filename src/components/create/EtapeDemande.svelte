<script lang="ts">
import { untrack } from 'svelte';
import { desktop } from '@/lib/bureau.svelte';
import { type Ecran, facons } from '@/lib/creation';
import { draft } from '@/lib/draft.svelte';
import { preparation } from '@/lib/preparation.svelte';
import { production } from '@/lib/production.svelte';
import { storyWriter, writerSite } from '@/lib/settings.svelte';
import AccountGuide from '../AccountGuide.svelte';
import { card, segment, segmentGroup } from '../ui';
import AskButtons from './AskButtons.svelte';
import Recapitulatif from './Recapitulatif.svelte';

// Dernier écran avant l’envoi : les choix relus d’un coup d’œil, la façon de les traiter, et l’envoi juste en dessous.
let { chat, writer, writingStatus, onmodifier }: { chat: boolean; writer: string; writingStatus: string; onmodifier: (e: Ecran) => void } =
  $props();
const D = $derived(draft.d);
const busy = $derived(draft.busy ? draft.status || 'Opération en cours' : undefined);
const liste = $derived(facons(D));
const site = $derived(writerSite(storyWriter()));
const envoi = $derived(!chat && draft.canAsk());
// Le compte se vérifie seul à l’ouverture de l’écran, une fois. Dès qu’un verdict est connu, il n’est plus « unknown » :
// rien ne repart, et le bouton « Vérifier » reste au créateur. Une vérification ne lance aucune génération.
const inconnu = $derived(envoi && desktop.disponible && desktop.prets && production.conn[site] === 'unknown' ? site : undefined);
$effect(() => {
  const compte = inconnu;
  if (compte) untrack(() => void production.verifierSeul([compte]));
});
const alerte = $derived(production.conn[site] === 'limite' || !preparation.pret(site));
</script>

<section class="{card} grid max-w-[960px] gap-bloc" aria-label="Ta demande">
  <Recapitulatif {onmodifier} />
  <div class="flex items-center gap-bloc border-t border-border-subtle pt-bloc">
    <p id="tFacon" class="w-32 shrink-0 text-xs text-fg-muted">Façon de faire</p>
    <div class="flex min-w-0 flex-1 flex-wrap items-center gap-3">
      <div class={segmentGroup} role="group" aria-labelledby="tFacon">
        {#each liste as f (f.titre)}
          <button type="button" class={segment} aria-pressed={!!D.reinvent === f.libre} disabled={!!busy} title={busy} onclick={() => draft.choisirFacon(f.libre)}>{f.titre}</button>
        {/each}
      </div>
      <p class="min-w-0 flex-1 text-sm text-fg-muted" aria-live="polite">{liste.find((f) => f.libre === !!D.reinvent)?.detail}</p>
    </div>
  </div>
  <div class="flex flex-wrap items-center gap-3 border-t border-border-subtle pt-cartes">
    <AskButtons {chat} {writer} {writingStatus} />
  </div>
  {#if envoi && !draft.busy && alerte}<AccountGuide writing {site} target="askAdaptation" />{/if}
</section>
