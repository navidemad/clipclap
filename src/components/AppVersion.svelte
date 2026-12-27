<script lang="ts">
import Package from '@lucide/svelte/icons/package';
import RefreshCw from '@lucide/svelte/icons/refresh-cw';
import { detailMiseAJour } from '@/lib/miseAJour.svelte';
import type { EtatMiseAJour } from '@/lib/platform/contrat';
import { card, hint } from './ui';
import Button from './ui/Button.svelte';
import Notice from './ui/Notice.svelte';

// Carte « Version » de Réglages : le numéro installé, la recherche à la demande et le redémarrage qui installe.
let {
  etat,
  echec = '',
  onverifier,
  oninstaller,
}: {
  etat: EtatMiseAJour;
  echec?: string;
  onverifier: () => void;
  oninstaller: () => void;
} = $props();
const detail = $derived(detailMiseAJour(etat));
const nouvelle = $derived(etat.etat === 'prete' || etat.etat === 'redemarrage' || etat.etat === 'bloquee' ? etat.version : '');
</script>

<section id="version" class="{card} grid gap-bloc scroll-mt-6" aria-labelledby="tVersion">
  <div class="flex items-center justify-between gap-3">
    <div class="grid gap-1">
      <h2 id="tVersion" class="flex items-center gap-2 text-lg font-semibold"><Package size={20} class="shrink-0 text-link" aria-hidden="true" />Version</h2>
      <p class="text-fg">ClipClap <span class="font-mono">{etat.actuelle}</span></p>
    </div>
    {#if etat.etat === 'attente' || etat.etat === 'a-jour' || etat.etat === 'erreur' || etat.etat === 'recherche'}
      <Button size="sm" loading={etat.etat === 'recherche'} onclick={onverifier}>
        <RefreshCw size={16} aria-hidden="true" />{etat.etat === 'recherche' ? 'Recherche…' : 'Rechercher une mise à jour'}
      </Button>
    {/if}
  </div>
  {#if etat.etat === 'prete' || etat.etat === 'redemarrage'}
    <Notice tone="info" title="Mise à jour {nouvelle} prête">
      <p>{detail}</p>
      {#snippet aside()}
        <Button variant="primary" loading={etat.etat === 'redemarrage'} onclick={oninstaller}>
          {etat.etat === 'redemarrage' ? 'Redémarrage…' : 'Redémarrer et mettre à jour'}
        </Button>
      {/snippet}
    </Notice>
  {:else if etat.etat === 'bloquee'}
    <Notice tone="warning" title="Mise à jour {nouvelle} en attente"><p>{etat.message}</p></Notice>
  {:else if etat.etat === 'erreur'}
    <Notice tone="warning"><p>{detail}</p></Notice>
  {:else}
    <p class={hint} aria-live="polite">{detail}</p>
  {/if}
  {#if echec}
    <Notice tone="danger"><p>{echec}</p></Notice>
  {/if}
</section>
