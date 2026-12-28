<script lang="ts">
import Check from '@lucide/svelte/icons/check';
import Play from '@lucide/svelte/icons/play';
import RefreshCw from '@lucide/svelte/icons/refresh-cw';
import { momentsAlerte } from '@/lib/alerteScene';
import { propositionsVideos } from '@/lib/controles';
import { toast } from '@/lib/feedback.svelte';
import { production } from '@/lib/production.svelte';
import type { Reviewed } from '@/lib/quality';
import { avisGarde } from '@/lib/relecture';
import { estHiggsfield } from '@/lib/tabs';
import { coutReprise, type Verification } from '@/lib/verification.svelte';
import GenerationDialog from '../GenerationDialog.svelte';
import { hint } from '../ui';
import Button from '../ui/Button.svelte';
import Notice from '../ui/Notice.svelte';

// Une vidéo signalée, à côté de l’image : quoi regarder, un bouton par passage, puis deux réponses.
// Même règle qu’au montage (`PropositionControle`) : refaire passe toujours par la confirmation du prix.
let {
  clip,
  verification,
  onlire,
  onretry,
  ongarde,
}: {
  clip: Reviewed;
  verification: Verification;
  /** Place la vidéo de la scène un peu avant ce moment et la lance. */
  onlire: (temps: number) => void;
  /** Absent quand aucune vidéo ne peut être demandée. */
  onretry?: (n: number) => void;
  ongarde?: () => void;
} = $props();
let confirmation = $state<GenerationDialog>();
let occupe = $state(false);
let erreur = $state('');
const proposition = $derived(propositionsVideos([clip])[0]);
const moments = $derived(momentsAlerte(proposition?.constats ?? []));
// Le coût d’une vidéo se lit déjà sous « Refaire ». Ici, seul le passage par l’IA avant elle reste à dire.
const reecriture = $derived(estHiggsfield(production.prochainMoteur));
const attente = $derived(
  production.running
    ? 'Attends la fin de la production.'
    : occupe || verification.preparation !== undefined
      ? 'Attends la fin de l’opération en cours.'
      : undefined,
);
const bloque = $derived(attente ?? (onretry ? undefined : (production.blockedReason(3) ?? 'Attends la fin du montage.')));
async function agir(geste: () => Promise<string | undefined>) {
  occupe = true;
  erreur = '';
  try {
    erreur = (await geste()) ?? '';
  } catch {
    erreur = 'Non enregistré. Attends la fin de l’opération en cours, puis réessaie.';
  } finally {
    occupe = false;
  }
}
const garder = () =>
  agir(async () => {
    if (!clip.url) return;
    const cle = `video:${clip.n}`;
    await production.noterAvis(cle, avisGarde(clip.url, production.state.avis?.[cle]));
    production.dialogues.accept(clip.url);
    toast('Vidéo gardée');
    ongarde?.();
  });
const refaire = () =>
  agir(async () => {
    const refus = await verification.preparer(clip.n, proposition.correction);
    if (!refus) onretry?.(clip.n);
    return refus;
  });
</script>

{#if proposition}
  <Notice tone="warning" title="À regarder avant de garder cette vidéo">
    {#each proposition.constats as constat (constat)}<p>{constat}</p>{/each}
    <p><strong>Ce qui change si tu la refais</strong> · «&nbsp;{proposition.correction}&nbsp;»</p>
    {#snippet extra()}
      <div class="flex flex-wrap items-center gap-controle" role="group" aria-label="Décider pour la scène {clip.n}">
        {#each moments as t (t)}
          <Button size="sm" onclick={() => onlire(t)}><Play size={16} aria-hidden="true" />Voir le passage à {t.toFixed(1).replace('.', ',')} s</Button>
        {:else}
          <Button size="sm" onclick={() => onlire(0)}><Play size={16} aria-hidden="true" />Voir la vidéo</Button>
        {/each}
        <Button size="sm" disabled={!!attente} title={attente} onclick={garder}><Check size={16} aria-hidden="true" />C’est bon, je la garde</Button>
        <Button size="sm" aria-haspopup="dialog" disabled={!!bloque} title={bloque} onclick={() => confirmation?.open()}><RefreshCw size={16} aria-hidden="true" />Refaire la vidéo</Button>
      </div>
      {#if reecriture}<p class={hint}>Refaire : {coutReprise(clip.n)}</p>{/if}
      <p role="status" class="empty:hidden">{verification.preparation === clip.n ? 'Préparation de la nouvelle vidéo. Le prix s’affichera ensuite.' : ''}</p>
      {#if erreur}<p role="alert" class="text-danger">{erreur}</p>{/if}
    {/snippet}
  </Notice>
  <GenerationDialog bind:this={confirmation} label="Vidéo, scène {clip.n}" video ready pending={false} onconfirm={refaire} />
{/if}
