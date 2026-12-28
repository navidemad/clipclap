<script lang="ts">
import ArrowLeft from '@lucide/svelte/icons/arrow-left';
import Clapperboard from '@lucide/svelte/icons/clapperboard';
import Eye from '@lucide/svelte/icons/eye';
import { filmARevoir } from '@/lib/aRevoir';
import { nomScenes } from '@/lib/controles';
import { stepOf, stepPath, stepTitles } from '@/lib/filmSteps';
import type { EtatMontage } from '@/lib/platform/montage';
import { production } from '@/lib/production.svelte';
import type { Reviewed } from '@/lib/quality';
import type { Verification } from '@/lib/verification.svelte';
import StepHead from '../StepHead.svelte';
import Button from '../ui/Button.svelte';
import Notice from '../ui/Notice.svelte';
import Deliverables from './Deliverables.svelte';
import DernierMP4 from './DernierMP4.svelte';
import FilmExporte from './FilmExporte.svelte';
import MontagePanel from './MontagePanel.svelte';
import PublierTikTok from './PublierTikTok.svelte';

// Troisième onglet du montage, ouvert dès qu’un MP4 existe, et tout seul à la fin du rendu : le film, le texte, la musique,
// l’envoi au téléphone et la sauvegarde. Recréer le MP4 repasse par Export, qui suit le rendu et ramène ici.
let {
  rendu,
  clips,
  verification,
  onexport,
  onrevoir,
  onminiature,
}: {
  rendu: EtatMontage;
  clips: Reviewed[];
  verification: Pick<Verification, 'propositions' | 'calages'>;
  onexport: () => void;
  /** Ouvre le montage sur une scène à revoir. */
  onrevoir: (n: number) => void;
  onminiature: () => void;
} = $props();
// Le fichier est bon, le film peut encore avoir des scènes signalées : on le rappelle avant de publier, sans rien bloquer.
const aRevoir = $derived(filmARevoir(clips, verification).map((s) => s.n));
const etape = stepOf('Publication sur TikTok');
const enCours = $derived(!!rendu.etape || !!production.progress.montage);
function recreer() {
  onexport();
  void production.creerFilm();
}
</script>

<section class="grid min-w-0 grid-cols-1 gap-cartes [--lecteur:clamp(240px,calc((100dvh-470px)*9/16),440px)]" aria-label="Publication du film">
  <StepHead id="tPublication" path={stepPath(etape)} title={stepTitles[etape]} sub="Regarde ton film, prépare le texte et la musique, puis envoie-le vers ton téléphone. ClipClap ne publie rien à ta place.">
    <Button onclick={onexport}><ArrowLeft size={16} aria-hidden="true" />Retour à l’export</Button>
    {#if !enCours}
      <Button disabled={production.running} title={production.running ? 'Attends la fin de la production.' : undefined} onclick={recreer}><Clapperboard size={16} aria-hidden="true" />Recréer le MP4</Button>
    {/if}
  </StepHead>
  <MontagePanel {rendu} d3 />
  {#if aRevoir.length && !enCours}
    <Notice tone="warning">Le fichier est prêt, mais {aRevoir.length > 3 ? `${aRevoir.length} scènes` : nomScenes(aRevoir)} {aRevoir.length > 1 ? 'attendent' : 'attend'} encore ton regard.
      {#snippet aside()}<Button size="sm" onclick={() => onrevoir(aRevoir[0])}><Eye size={16} aria-hidden="true" />Revoir au montage</Button>{/snippet}
    </Notice>
  {/if}
  <PublierTikTok {onminiature}>
    {#snippet film()}
      {#if rendu.film}
        {const mp4 = $derived(rendu.film)}
        <section aria-label="Dernier montage" class="grid gap-bloc">
          {#key mp4.jeton}
            <FilmExporte film={mp4} />
            <DernierMP4 film={mp4} projet={rendu.projet} />
          {/key}
        </section>
      {/if}
    {/snippet}
    <Deliverables montage />
  </PublierTikTok>
</section>
