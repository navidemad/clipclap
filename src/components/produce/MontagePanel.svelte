<script lang="ts">
import type { EtatMontage } from '@/lib/platform/montage';
import { production } from '@/lib/production.svelte';
import { durationLabel } from '@/lib/text';
import { card } from '../ui';
import Button from '../ui/Button.svelte';
import Notice from '../ui/Notice.svelte';

// Dernier MP4 créé par l'app, et ce qui a interrompu le montage. La voie manuelle attend en bas de l’export (`MontageManuel`).
// `regarder` : hors de l’export, l’en-tête d’étape ne propose pas déjà de regarder le film.
let {
  rendu,
  d3,
  regarder = false,
  onview,
}: { rendu?: EtatMontage; d3: boolean; regarder?: boolean; onview: (src: string, video: boolean) => void } = $props();
// Lue dans le fichier : la frise peut avoir changé depuis ce rendu.
let duree = $state<{ jeton: string; secondes: number }>();
const montage = window.studio?.montage;
let issue = $state('');
async function showFilm() {
  issue = '';
  try {
    await montage?.montrer(rendu?.projet ?? '');
  } catch {
    issue = 'Film introuvable. Relance le montage.';
  }
}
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
{/if}
