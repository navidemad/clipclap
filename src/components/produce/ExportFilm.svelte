<script lang="ts">
import ArrowLeft from '@lucide/svelte/icons/arrow-left';
import Clapperboard from '@lucide/svelte/icons/clapperboard';
import Send from '@lucide/svelte/icons/send';
import { filmPret, stepOf, stepPath, stepTitles } from '@/lib/filmSteps';
import { styleSousTitres } from '@/lib/mix';
import type { EtatMontage } from '@/lib/platform/montage';
import { production } from '@/lib/production.svelte';
import { qualitySummary, type Reviewed } from '@/lib/quality';
import FilmPlayer from '../FilmPlayer.svelte';
import FilmSummary from '../FilmSummary.svelte';
import StepHead from '../StepHead.svelte';
import { card, hint } from '../ui';
import Button from '../ui/Button.svelte';
import Notice from '../ui/Notice.svelte';
import DernierMP4 from './DernierMP4.svelte';
import FilmExporte from './FilmExporte.svelte';
import MontagePanel from './MontagePanel.svelte';

// Export : le film à gauche dans l’habillage de TikTok, ce qui mérite un regard à droite. Une seule action principale :
// créer le MP4, puis passer à la publication.
let {
  rendu,
  clips,
  selected = $bindable(),
  onmontage,
  onpublier,
}: { rendu?: EtatMontage; clips: Reviewed[]; selected: number; onmontage: () => void; onpublier: () => void } = $props();
const etape = stepOf('Export');
const enCours = $derived(!!rendu?.etape || !!production.progress.montage);
const film = $derived(rendu?.film);
// Après un échec, l’ancien film reste lisible, mais le recréer passe avant la publication.
const pret = $derived(!!film && !rendu?.erreur && !enCours);
const { pending, flagged, total } = $derived(qualitySummary(clips));
</script>

<section class="grid min-w-0 grid-cols-1 gap-cartes [--lecteur:clamp(260px,calc((100dvh-390px)*9/16),520px)]" aria-label="Export du film">
  <StepHead path={stepPath(etape)} title={enCours ? 'Suivi du montage' : pret ? filmPret.title : stepTitles[etape]} sub={pret ? filmPret.sub : enCours ? 'Le rendu continue même si tu quittes cet écran.' : undefined}>
    <Button onclick={onmontage}><ArrowLeft size={16} aria-hidden="true" />Retour au montage</Button>
    {#if !enCours}
      <Button id={pret ? undefined : 'nextStep'} variant={pret ? 'secondary' : 'primary'} disabled={production.running} title={production.running ? 'Attends la fin de la production.' : undefined}
        onclick={() => production.creerFilm()}><Clapperboard size={16} aria-hidden="true" />{film ? 'Recréer le MP4' : 'Créer le MP4'}</Button>
    {/if}
    {#if pret}<Button id="nextStep" variant="primary" onclick={onpublier}><Send size={16} aria-hidden="true" />Passer à la publication</Button>{/if}
  </StepHead>
  {#if production.operationError}
    <Notice tone="danger">{production.operationError}
      {#snippet aside()}<Button size="sm" onclick={() => (production.operationError = '')}>Fermer</Button>{/snippet}
    </Notice>
  {/if}
  <MontagePanel {rendu} d3 />
  <section class="grid grid-cols-[var(--lecteur)_minmax(0,1fr)] items-start gap-sections" aria-label={film ? 'Dernier montage' : 'Lecture du film'}>
    <div class="sticky top-sous-bandeau">
      {#if film}{#key film.jeton}<FilmExporte {film} />{/key}
      {:else}<FilmPlayer inline duree={false} bind:selected />{/if}
    </div>
    {#if film && rendu}
      <div class="{card} w-fit max-w-full">{#key film.jeton}<DernierMP4 {film} projet={rendu.projet} />{/key}</div>
    {:else}
      <section class="{card} grid w-fit max-w-full gap-bloc" aria-labelledby="tAvant">
        <h2 id="tAvant" class="text-lg font-semibold">Avant de créer le MP4</h2>
        <FilmSummary />
        {#if pending}<p role="status" class="text-sm text-fg-muted">Analyse des vidéos en cours · {total - pending} sur {total}</p>
        {:else if flagged}<p class="text-sm text-warning">! {flagged} vidéo{flagged > 1 ? 's' : ''} à vérifier au montage</p>{/if}
        <div class="grid gap-1 text-sm">
          <p>{production.durationSummary}</p>
          <p class={hint}>{styleSousTitres(production.mix)}</p>
        </div>
      </section>
    {/if}
  </section>
</section>
