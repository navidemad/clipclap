<script lang="ts">
import { toast } from '@/lib/feedback.svelte';
import { buildSrt } from '@/lib/parse';
import { montageSteps, os } from '@/lib/platform';
import type { EtatMontage } from '@/lib/platform/montage';
import { production } from '@/lib/production.svelte';
import { durationLabel } from '@/lib/text';
import { card } from '../ui';
import Button from '../ui/Button.svelte';
import Notice from '../ui/Notice.svelte';
import StatusBadge from '../ui/StatusBadge.svelte';

// Dernier MP4 créé par l'app, puis les fichiers et le script de secours pour monter à la main.
// `regarder` : hors de l’export, l’en-tête d’étape ne propose pas déjà de regarder le film.
let {
  rendu,
  d3,
  regarder = false,
  outLabel,
  onview,
}: { rendu?: EtatMontage; d3: boolean; regarder?: boolean; outLabel: string; onview: (src: string, video: boolean) => void } = $props();
// Lue dans le fichier : la frise peut avoir changé depuis ce rendu.
let duree = $state<{ jeton: string; secondes: number }>();
const montage = window.studio?.montage;
let issue = $state('');
let showSrt = $state(false);
async function showFilm() {
  issue = '';
  try {
    await montage?.montrer(rendu?.projet ?? '');
  } catch {
    issue = 'Film introuvable. Relance le montage.';
  }
}
async function findScript(copy: boolean) {
  issue = '';
  const script = production.state.script;
  if (!script) return;
  try {
    const command = await window.studio.telechargements.script(script.id, script.relative, copy);
    if (!copy) return;
    if (!command) {
      issue = 'Utilise les étapes manuelles ci-dessous.';
      return;
    }
    await navigator.clipboard.writeText(command);
    toast('Commande copiée. Colle-la dans le Terminal et appuie sur Entrée.');
  } catch {
    issue = 'Commande indisponible. Prépare à nouveau le montage ou suis les étapes manuelles.';
  }
}
// Scènes dont la vidéo manque : ce qui rend un montage déjà préparé périmé
const staleScenes = $derived(
  production.jobs
    .filter((j) => j.kind === 'video' && !production.ready[j.out])
    .map((j) => `scène ${j.n}`)
    .join(', '),
);
</script>

{#if issue}
  <Notice tone="danger">{issue}
    {#snippet aside()}<Button size="sm" onclick={()=>issue=''}>Fermer</Button>{/snippet}
  </Notice>
{/if}
{#if rendu?.film || rendu?.erreur}
  <section aria-label="Dernier montage" class="{card} grid gap-bloc">
    {#if rendu.erreur}<Notice tone="danger">{rendu.erreur} Tu peux relancer le montage ou préparer les fichiers pour le faire à la main.</Notice>{/if}
    {#if rendu.film}
      {const film=$derived(rendu.film)}
      <div class="flex flex-wrap items-center gap-3">
        <div class="min-w-0 flex-1">
          <h2 class="text-lg font-semibold">Dernier MP4 vérifié</h2>
          <p role="status" class="text-sm text-fg-muted">{duree?.jeton === film.jeton ? `${durationLabel(duree.secondes)} · ` : ''}720 × 1 280 · 30 images/s</p>
          <!-- svelte-ignore a11y_media_has_caption -->
          <video hidden preload="metadata" src={'/films/'+film.jeton} onloadedmetadata={e=>{duree={jeton:film.jeton,secondes:e.currentTarget.duration}}}></video>
        </div>
        {#if regarder || rendu.erreur || !d3}<Button onclick={()=>onview('/films/'+film.jeton,true)}>Regarder le film</Button>{/if}
        <Button variant="ghost" onclick={showFilm}>Montrer le fichier</Button>
      </div>
      {#if film.mode==='separes'}<p class="text-warning">Les sous-titres sont sur une piste séparée. TikTok ne les affichera pas.</p>{/if}
    {/if}
  </section>
{/if}
{#if production.montageError && d3}
  <Notice tone="danger" title="Préparation interrompue">
    <p>{production.montageError}</p>
    <p>Une fois le problème réglé, relance « Exporter les fichiers pour un montage manuel ».</p>
  </Notice>
{:else if production.state.exported && !production.progress.montage && !rendu?.etape}
  <details open={!d3 || !!rendu?.erreur}>
  <summary class="text-sm font-semibold text-link">Montage manuel · SRT et scripts</summary>
  <section aria-labelledby="tMontage" class="{card} grid gap-bloc">
    <!-- Le titre dit l'état réel : des fichiers de montage périmés ne sont pas « prêts » -->
    <h2 id="tMontage" class="text-lg font-semibold">{d3 ? 'Assemble ton film sur ton ordinateur' : 'Prépare à nouveau le montage'}</h2>
    {#if !d3}<p class="text-sm text-warning"><StatusBadge status="blocked" label="Montage bloqué" /> Vérifie les vidéos modifiées ou manquantes ({staleScenes}). Quand elles sont prêtes, clique sur « Exporter les fichiers pour un montage manuel ».</p>{/if}
    {#if d3}
      <div class="flex flex-wrap gap-2"><Button size="sm" disabled={production.running} onclick={()=>production.exportMontage()}>Exporter les fichiers pour un montage manuel</Button>
        <Button size="sm" onclick={()=>showSrt=!showSrt}>{showSrt?'Masquer':'Afficher'} sous-titres.srt</Button></div>
      {#if showSrt}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex (défilement clavier) -->
    <pre role="region" aria-label="Sous-titres SRT" tabindex="0" class="max-h-52 overflow-auto whitespace-pre-wrap text-xs">{buildSrt(production.timeline)||'Aucun sous-titre.'}</pre>{/if}
      <p class="text-sm text-fg-muted">Les fichiers sont prêts. Lance le script pour suivre les 4 étapes du montage avec FFmpeg dans {os==='windows'?'la fenêtre de commande':'le Terminal'}.</p>
      <p class="text-xs text-fg-muted">Le script réutilise les plans inchangés. Pour libérer de la place après le montage, tu peux supprimer le dossier .studio-cache du film. Le prochain montage recalculera les plans.</p>
      {#if production.state.script}
        <div class="flex flex-wrap gap-2">
          <Button onclick={()=>findScript(false)}>Montrer {os==='windows'?'montage.bat':'montage.sh'} dans son dossier</Button>
          {#if os==='mac'}
            <Button onclick={()=>findScript(true)}>Copier la commande de montage</Button>
          {/if}
        </div>
        {#if os==='mac'}<p class="text-sm">Colle la commande dans le Terminal et appuie sur Entrée. Tu peux aussi suivre ces étapes manuelles.</p>{/if}
      {/if}
      <ol class="list-decimal space-y-2 pl-5 text-sm marker:font-semibold marker:text-link [overflow-wrap:anywhere]">
        {#each montageSteps(production.state.exportFolder ?? outLabel) as step (step)}<li>{step}</li>{/each}
      </ol>
    {/if}
  </section>
  </details>
{/if}
