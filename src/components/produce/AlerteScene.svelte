<script lang="ts">
import ArrowRight from '@lucide/svelte/icons/arrow-right';
import Check from '@lucide/svelte/icons/check';
import Play from '@lucide/svelte/icons/play';
import RefreshCw from '@lucide/svelte/icons/refresh-cw';
import { momentsAlerte } from '@/lib/alerteScene';
import { propositionsVideos } from '@/lib/controles';
import { toast } from '@/lib/feedback.svelte';
import { production } from '@/lib/production.svelte';
import type { Reviewed } from '@/lib/quality';
import { avisGarde } from '@/lib/relecture';
import type { Verification } from '@/lib/verification.svelte';
import Button from '../ui/Button.svelte';
import Notice from '../ui/Notice.svelte';

// Une vidéo signalée, à côté de l’image : quoi regarder, un bouton par passage, puis deux réponses.
// « Refaire » ouvre les choix de `RefaireVideo`, le seul endroit de l’étape qui demande une nouvelle vidéo.
let {
  clip,
  verification,
  suivante,
  onlire,
  onrefaire,
  ongarde,
}: {
  clip: Reviewed;
  verification: Verification;
  /** Prochaine scène à regarder : la garder y mène, sans repasser par le film. */
  suivante?: number;
  /** Place la vidéo de la scène un peu avant ce moment et la lance. */
  onlire: (temps: number) => void;
  onrefaire: () => void;
  ongarde?: () => void;
} = $props();
let occupe = $state(false);
let erreur = $state('');
const proposition = $derived(propositionsVideos([clip])[0]);
const moments = $derived(momentsAlerte(proposition?.constats ?? []));
const attente = $derived(
  production.running
    ? 'Attends la fin de la production.'
    : occupe || verification.preparation !== undefined
      ? 'Attends la fin de l’opération en cours.'
      : undefined,
);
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
</script>

{#if proposition}
  <Notice tone="warning" title="À regarder avant de garder cette vidéo">
    {#each proposition.constats as constat (constat)}<p>{constat}</p>{/each}
    {#snippet extra()}
      <div class="flex flex-wrap items-center gap-controle" role="group" aria-label="Décider pour la scène {clip.n}">
        {#each moments as t (t)}
          <Button size="sm" onclick={() => onlire(t)}><Play size={16} aria-hidden="true" />Voir le passage à {t.toFixed(1).replace('.', ',')} s</Button>
        {:else}
          <Button size="sm" onclick={() => onlire(0)}><Play size={16} aria-hidden="true" />Voir la vidéo</Button>
        {/each}
        <Button size="sm" disabled={!!attente} title={attente} onclick={garder}>{#if suivante}<ArrowRight size={16} aria-hidden="true" />Garder et passer à la scène {suivante}{:else}<Check size={16} aria-hidden="true" />C’est bon, je la garde{/if}</Button>
        <Button size="sm" aria-haspopup="dialog" disabled={!!attente} title={attente} onclick={onrefaire}><RefreshCw size={16} aria-hidden="true" />Refaire la vidéo</Button>
      </div>
      {#if erreur}<p role="alert" class="text-danger">{erreur}</p>{/if}
    {/snippet}
  </Notice>
{/if}
