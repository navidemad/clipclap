<script lang="ts">
import Download from '@lucide/svelte/icons/download';
import RefreshCw from '@lucide/svelte/icons/refresh-cw';
import { detailMiseAJour } from '@/lib/miseAJour.svelte';
import type { EtatMiseAJour } from '@/lib/platform/contrat';
import Button from './ui/Button.svelte';

// Tout en bas de la barre latérale : le numéro installé, et le redémarrage quand une version attend.
let {
  etat,
  echec = '',
  reduit = false,
  onverifier,
  oninstaller,
}: {
  etat: EtatMiseAJour;
  echec?: string;
  reduit?: boolean;
  onverifier: () => void;
  oninstaller: () => void;
} = $props();
const detail = $derived(detailMiseAJour(etat));
const prete = $derived(etat.etat === 'prete' || etat.etat === 'redemarrage' ? etat : undefined);
const mot = $derived({ 'a-jour': 'À jour', recherche: 'Recherche…', erreur: '! Non vérifiée' }[etat.etat as string] ?? '');
const cherchable = $derived(['attente', 'a-jour', 'erreur', 'recherche'].includes(etat.etat));
/** Ce qui demande une explication écrite : une infobulle seule passerait inaperçue. */
const message = $derived(echec || (etat.etat === 'bloquee' ? detail : prete?.etat === 'redemarrage' && prete.raison ? detail : ''));
</script>

<section aria-label="Version" class="grid gap-1 text-xs text-fg-subtle {reduit ? 'justify-items-center text-center' : 'px-3'}">
  {#if prete}
    <Button size="sm" fullWidth={!reduit} loading={prete.etat === 'redemarrage'} aria-label="Redémarrer et installer ClipClap {prete.version}" title={detail} onclick={oninstaller}>
      {#if prete.etat === 'prete'}<Download size={14} aria-hidden="true" />{/if}{#if !reduit}{prete.etat === 'prete' ? `Installer la ${prete.version}` : 'Redémarrage…'}{/if}
    </Button>
  {/if}
  <div class="flex min-h-8 items-center gap-1">
    <p title={detail}><span class="tabular-nums">{reduit ? etat.actuelle : `ClipClap ${etat.actuelle}`}</span>{#if mot && !reduit}<span aria-live="polite">{` · ${mot}`}</span>{/if}</p>
    {#if cherchable && !reduit}
      <span class="ml-auto"><Button size="sm" variant="ghost" disabled={etat.etat === 'recherche'} aria-label="Rechercher une mise à jour" title={etat.etat === 'recherche' ? detail : `Rechercher une mise à jour. ${detail}`} onclick={onverifier}><RefreshCw size={14} aria-hidden="true" /></Button></span>
    {/if}
  </div>
  {#if message && !reduit}<p role="status" class={echec ? 'text-danger' : 'text-warning'}>{message}</p>{/if}
</section>
