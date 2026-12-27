<script lang="ts">
import type { ComponentProps } from 'svelte';
import { filmPret, stepOf, stepPath, stepTitles } from '@/lib/filmSteps';
import { styleSousTitres } from '@/lib/mix';
import type { EtatMontage } from '@/lib/platform/montage';
import { production } from '@/lib/production.svelte';
import { qualitySummary } from '@/lib/quality';
import FilmPlayer from '../FilmPlayer.svelte';
import FilmSummary from '../FilmSummary.svelte';
import MusicLibrary from '../MusicLibrary.svelte';
import type QualityReview from '../QualityReview.svelte';
import StepHead from '../StepHead.svelte';
import { card, hint } from '../ui';
import Button from '../ui/Button.svelte';
import Notice from '../ui/Notice.svelte';
import Switch from '../ui/Switch.svelte';
import Deliverables from './Deliverables.svelte';
import FilmExporte from './FilmExporte.svelte';
import MontageManuel from './MontageManuel.svelte';
import MontagePanel from './MontagePanel.svelte';
import PublierTikTok from './PublierTikTok.svelte';

// Export : le film à gauche dans l’habillage de TikTok, ce qu’il reste à faire à droite. Une seule action principale :
// créer le MP4, puis l’envoyer vers le téléphone.
let {
  rendu,
  clips,
  outLabel,
  selected = $bindable(),
  onmontage,
  onprofil,
}: {
  rendu?: EtatMontage;
  clips: ComponentProps<typeof QualityReview>['clips'];
  outLabel: string;
  selected: number;
  onmontage: () => void;
  onprofil: () => void;
} = $props();
const etape = stepOf('Export');
const montage = window.studio?.montage;
const enCours = $derived(!!rendu?.etape || !!production.progress.montage);
const film = $derived(rendu?.film);
// Après un échec, l’ancien film reste lisible, mais le recréer passe avant l’envoi.
const pret = $derived(!!film && !rendu?.erreur && !enCours);
const { pending, flagged, total } = $derived(qualitySummary(clips));
let habillage = $state(true);
</script>

{#snippet creer(principal: boolean)}
  <Button id={principal ? 'nextStep' : undefined} variant={principal ? 'primary' : 'secondary'} disabled={production.running} title={production.running ? 'Attends la fin de la production.' : undefined}
    onclick={() => (montage ? production.creerFilm() : production.exportMontage())}>{montage ? (film ? 'Recréer le MP4' : 'Créer le MP4') : 'Exporter les fichiers pour un montage manuel'}</Button>
{/snippet}

<section class="grid min-w-0 grid-cols-1 gap-cartes [--lecteur:clamp(260px,calc((100dvh-390px)*9/16),520px)]" aria-label="Export du film">
  <StepHead path={stepPath(etape)} title={enCours ? 'Suivi du montage' : pret ? filmPret.title : stepTitles[etape]} sub={pret ? filmPret.sub : enCours ? 'Le rendu continue même si tu quittes cet écran.' : undefined}>
    <Switch label="Habillage TikTok" bind:checked={habillage} />
    <Button onclick={onmontage}>Retour au montage</Button>
    {#if !enCours}{@render creer(!pret)}{/if}
  </StepHead>
  {#if production.operationError}
    <Notice tone="danger">{production.operationError}
      {#snippet aside()}<Button size="sm" onclick={() => (production.operationError = '')}>Fermer</Button>{/snippet}
    </Notice>
  {/if}
  <MontagePanel {rendu} d3 />
  <div class="grid grid-cols-[var(--lecteur)_minmax(0,1fr)] items-start gap-sections">
    <section class="sticky top-sous-bandeau" aria-label={film ? 'Dernier montage' : 'Lecture du film'}>
      {#if film}{#key film.jeton}<FilmExporte {film} {habillage} />{/key}
      {:else}<FilmPlayer inline duree={false} {habillage} bind:selected />{/if}
    </section>
    <div class="grid min-w-0 grid-cols-1 gap-cartes">
      {#if film}<PublierTikTok principal={pret} {onprofil} />
      {:else}
        <section class="{card} grid gap-bloc" aria-labelledby="tAvant">
          <h2 id="tAvant" class="text-lg font-semibold">Avant de créer le MP4</h2>
          <FilmSummary />
          {#if pending}<p role="status" class="text-sm text-fg-muted">Analyse des vidéos en cours · {total - pending} sur {total}</p>
          {:else if flagged}<p class="text-sm text-warning">! {flagged} vidéo{flagged > 1 ? 's' : ''} à vérifier au montage</p>{/if}
          <dl class="grid grid-cols-2 gap-cartes text-sm">
            <div class="grid content-start gap-1"><dt class="font-semibold">Image et sous-titres</dt>
              <dd>{production.durationSummary}</dd>
              <dd class={hint}>{styleSousTitres(production.mix)}</dd></div>
            <div class="grid content-start gap-1"><dt class="font-semibold">Musique, à ajouter dans TikTok</dt>
              <dd><MusicLibrary compact /></dd></div>
          </dl>
        </section>
      {/if}
      <Deliverables filmReady={!!film} {outLabel} montage />
      <MontageManuel {rendu} {outLabel} />
    </div>
  </div>
</section>
