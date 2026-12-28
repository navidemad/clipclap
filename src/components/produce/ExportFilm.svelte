<script lang="ts">
import ArrowLeft from '@lucide/svelte/icons/arrow-left';
import Clapperboard from '@lucide/svelte/icons/clapperboard';
import Send from '@lucide/svelte/icons/send';
import { scenesARevoir } from '@/lib/avantExport';
import { stepOf, stepPath, stepTitles } from '@/lib/filmSteps';
import { styleSousTitres } from '@/lib/mix';
import { repliques } from '@/lib/parse';
import type { EtatMontage } from '@/lib/platform/montage';
import { production } from '@/lib/production.svelte';
import { qualitySummary, type Reviewed } from '@/lib/quality';
import type { Verification } from '@/lib/verification.svelte';
import EtatControle from '../EtatControle.svelte';
import FilmPlayer from '../FilmPlayer.svelte';
import FilmSummary from '../FilmSummary.svelte';
import StepHead from '../StepHead.svelte';
import { card, hint } from '../ui';
import Button from '../ui/Button.svelte';
import Notice from '../ui/Notice.svelte';
import MontagePanel from './MontagePanel.svelte';

// Export : le montage dans l’habillage de TikTok à gauche, les scènes à revoir juste à côté. Le MP4 créé se regarde dans Publication.
// Une seule action principale : créer le MP4, puis passer à la publication. La fin d’un rendu suivi ici l’ouvre (`mp4Cree`, ProduceView).
let {
  rendu,
  clips,
  verification,
  selected = $bindable(),
  onmontage,
  onscene,
  onpublier,
}: {
  rendu?: EtatMontage;
  clips: Reviewed[];
  verification: Pick<Verification, 'propositions' | 'calages' | 'etape'>;
  selected: number;
  onmontage: () => void;
  /** Ouvre le montage sur une scène à revoir. */
  onscene: (n: number) => void;
  onpublier: () => void;
} = $props();
const etape = stepOf('Export');
const enCours = $derived(!!rendu?.etape || !!production.progress.montage);
const film = $derived(rendu?.film);
// Après un échec, l’ancien film reste lisible, mais le recréer passe avant la publication.
const pret = $derived(!!film && !rendu?.erreur && !enCours);
const { pending, total } = $derived(qualitySummary(clips));
const scenes = $derived(
  scenesARevoir(clips, verification.propositions(false), {
    sansVoix: production.timeline.filter((s) => repliques(s.vid).length && production.calage(s) === 'estime').map((s) => s.n),
    decalees: verification.calages.map((c) => c.n),
  }),
);
// Le détail des scènes n’a plus d’intérêt pendant le rendu : une correction ferait échouer ce MP4.
const aRevoir = $derived(enCours ? [] : scenes);
</script>

<section class="grid min-w-0 grid-cols-1 gap-cartes [--lecteur:clamp(260px,calc((100dvh-390px)*9/16),520px)]" aria-label="Export du film">
  <StepHead path={stepPath(etape)} title={enCours ? 'Suivi du montage' : stepTitles[etape]} sub={enCours ? (rendu?.etape ? 'La publication s’ouvre dès que le MP4 est prêt. Le rendu continue même si tu quittes cet écran.' : undefined) : film ? 'Ton MP4 existe déjà. Recrée-le si tu as changé le montage.' : undefined}>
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
  <section class="grid items-start gap-sections {aRevoir.length > 4 ? 'grid-cols-[var(--lecteur)_minmax(0,1fr)]' : 'grid-cols-[var(--lecteur)_minmax(0,var(--panneau-large))]'}" aria-label="Lecture du film">
    <div class="sticky top-sous-bandeau"><FilmPlayer inline duree={false} bind:selected /></div>
      <section class="{card} grid gap-bloc" aria-labelledby="tAvant">
        <h2 id="tAvant" class="text-lg font-semibold">{enCours ? 'Dans ton film' : aRevoir.length ? `${aRevoir.length} scène${aRevoir.length > 1 ? 's' : ''} à revoir` : film ? 'Rien à revoir' : 'Ton film est prêt à créer'}</h2>
        {#if aRevoir.length}
          <p class="text-sm">Clique sur une scène pour la revoir au montage, ou crée le MP4 tel quel.</p>
          <FilmSummary scenes={aRevoir} {clips} {onscene} />
        {/if}
        {#if pending}<p role="status" class="text-sm text-fg-muted">Analyse des vidéos en cours · {total - pending} sur {total}</p>
        {:else if verification.etape}<EtatControle controle={{ ton: 'cours', texte: 'L’IA vérifie encore le film.' }} />
        {:else if !aRevoir.length && !enCours}<EtatControle controle={{ ton: 'ok', texte: 'Aucune scène signalée.' }} />{/if}
        <div class="grid gap-1 text-sm">
          <p>{production.durationSummary}</p>
          <p class={hint}>{styleSousTitres(production.mix)}</p>
        </div>
      </section>
  </section>
</section>
