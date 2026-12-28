<script lang="ts">
import type { Ecran } from '@/lib/creation';
import { draft } from '@/lib/draft.svelte';
import { reportIssue } from '@/lib/feedback.svelte';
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
const facons = $derived(
  D.idea != null
    ? [
        { libre: false, titre: 'Développer mon idée', detail: `${writer} propose directement les personnages et le déroulé.` },
        { libre: true, titre: 'Explorer trois pistes', detail: 'Choisis une piste avant de détailler les scènes.' },
      ]
    : [
        { libre: false, titre: 'Adaptation fidèle', detail: 'Garde l’histoire, l’accroche et la chute, avec de nouveaux personnages.' },
        { libre: true, titre: 'Réinventer le concept', detail: 'Garde la trame et la chute. Tu choisis entre trois idées inédites.' },
      ],
);
function choisir(libre: boolean) {
  draft.d.reinvent = libre;
  void draft.save().catch(() => reportIssue('Brouillon non enregistré. Vérifie l’espace libre et réessaie.'));
}
</script>

<section class="{card} grid max-w-[960px] gap-bloc" aria-label="Ta demande">
  <Recapitulatif {writer} {onmodifier} />
  <div class="flex items-center gap-bloc border-t border-border-subtle pt-bloc">
    <p id="tFacon" class="w-32 shrink-0 text-xs text-fg-muted">Façon de faire</p>
    <div class="flex min-w-0 flex-1 flex-wrap items-center gap-3">
      <div class={segmentGroup} role="group" aria-labelledby="tFacon">
        {#each facons as f (f.titre)}
          <button type="button" class={segment} aria-pressed={!!D.reinvent === f.libre} disabled={!!busy} title={busy} onclick={() => choisir(f.libre)}>{f.titre}</button>
        {/each}
      </div>
      <p class="min-w-0 flex-1 text-sm text-fg-muted" aria-live="polite">{facons.find((f) => f.libre === !!D.reinvent)?.detail}</p>
    </div>
  </div>
  <div class="flex flex-wrap items-center gap-3 border-t border-border-subtle pt-cartes">
    <AskButtons {chat} {writer} {writingStatus} />
  </div>
  {#if !chat && !draft.busy && draft.canAsk()}<AccountGuide writing site={writerSite(storyWriter())} target="askAdaptation" />{/if}
</section>
