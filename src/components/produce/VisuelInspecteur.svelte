<script lang="ts">
import ChevronLeft from '@lucide/svelte/icons/chevron-left';
import ChevronRight from '@lucide/svelte/icons/chevron-right';
import { tick } from 'svelte';
import { type Job, production } from '@/lib/production.svelte';
import { badgeText } from '@/lib/thumbnail';
import AvisImage from '../AvisImage.svelte';
import CompareImages from '../CompareImages.svelte';
import JobActions from '../JobActions.svelte';
import TakeHistory from '../TakeHistory.svelte';
import { card } from '../ui';
import Button from '../ui/Button.svelte';
import ExempleMiniature from './ExempleMiniature.svelte';
import ReglerMiniature from './ReglerMiniature.svelte';

// Le visuel choisi en grand, à droite des vignettes, avec tout ce qu’on peut en faire. Comme l’inspecteur de scène,
// les prises et la comparaison prennent la place de la fiche : la page reste visible.
let {
  cle,
  ordre,
  titre,
  exemple,
  late,
  onview,
  onchoisir,
}: {
  cle: string;
  /** Clés des visuels dans l’ordre de la page, pour les flèches. */
  ordre: string[];
  titre?: string;
  /** Titre de la miniature d’exemple, déjà dessiné par sa vignette. */
  exemple: string;
  late: boolean;
  onview: (src: string, video: boolean, imageKey?: string) => void;
  onchoisir: (cle: string) => void;
} = $props();
let panneau = $state<'prises' | 'variante'>();
const job = $derived<Job | undefined>(production.producer(cle));
const src = $derived(production.ready[cle] ? production.urls[cle] : undefined);
const place = $derived(ordre.indexOf(cle));
const nom = $derived(
  cle === 'mini' ? 'Miniature TikTok' : job?.group === 'char' ? (job.name ?? job.label) : `Scène ${job?.n}${titre ? ` : ${titre}` : ''}`,
);
const prises = $derived(production.takesFor(cle).length);
const reglages = $derived(cle === 'mini' ? production.thumbnail : undefined);
async function fermer() {
  panneau = undefined;
  await tick();
  document.getElementById(`prises-${cle}`)?.focus();
}
/** La fiche est recréée à chaque visuel : la même flèche reprend le focus pour continuer au clavier. */
async function aller(sens: -1 | 1) {
  onchoisir(ordre[place + sens]);
  await tick();
  const fleches = document.querySelectorAll<HTMLButtonElement>('[data-fleche]');
  (sens < 0 ? [...fleches] : [...fleches].reverse()).find((b) => !b.disabled)?.focus();
}
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex (défilement clavier sur les petites hauteurs) -->
<section id="job-{job?.id ?? cle}" aria-label="Visuel choisi" tabindex="0"
  class="{card} sticky top-sous-bandeau grid max-h-fenetre-libre gap-bloc overflow-y-auto [overflow-wrap:anywhere]">
  <header class="flex items-center gap-2">
    <h3 class="min-w-0 grow text-lg font-semibold">{nom}</h3>
    <Button size="sm" variant="ghost" data-fleche aria-label="Visuel précédent" disabled={place <= 0} title={place <= 0 ? 'Premier visuel' : undefined} onclick={() => aller(-1)}><ChevronLeft size={18} aria-hidden="true" /></Button>
    <span class="shrink-0 text-xs text-fg-muted tabular-nums">{place + 1} / {ordre.length}</span>
    <Button size="sm" variant="ghost" data-fleche aria-label="Visuel suivant" disabled={place >= ordre.length - 1} title={place >= ordre.length - 1 ? 'Dernier visuel' : undefined} onclick={() => aller(1)}><ChevronRight size={18} aria-hidden="true" /></Button>
  </header>
  {#if job && panneau === 'prises'}
    <TakeHistory {job} onclose={fermer} />
  {:else if job && panneau === 'variante'}
    <CompareImages {job} onclose={fermer} />
  {:else}
    {#if src}
      <button type="button" id="thumb-{job?.id}" class="mx-auto block max-w-full overflow-hidden rounded-md bg-sunk" aria-label="Agrandir : {job?.label}" onclick={() => onview(src, false, cle)}>
        <img {src} alt="" class="max-h-[46vh] max-w-full object-contain" />
      </button>
    {:else if cle === 'mini'}
      <div class="mx-auto aspect-[9/16] h-[40vh] overflow-hidden rounded-md bg-sunk"><ExempleMiniature titre={exemple} dejaDessine /></div>
    {:else}
      <p class="rounded-md bg-sunk p-6 text-center text-sm text-fg-muted">Image à créer.</p>
    {/if}
    {#if cle === 'mini' && !src}
      <p class="text-sm">C’est l’image que l’on voit sur ton profil avant de lancer la vidéo. ChatGPT dessine une affiche complète, avec un titre au style unique. Ici, le titre est posé provisoirement sur la première image du film.</p>
    {/if}
    {#if reglages}
      <p class="text-sm text-fg-muted">{src ? 'Réglages de la prochaine prise' : 'Titre prévu'} · {reglages.title}{badgeText(reglages) ? ` · ${badgeText(reglages)}` : ''}</p>
      <ReglerMiniature />
    {/if}
    {#if job}
      <div class="grid gap-2">
        <AvisImage {job} />
        <JobActions {job} awaitingResult={late} prisesVisibles onpanneau={(vue) => (panneau = vue)} />
        {#if prises}
          <Button size="sm" class="justify-self-start" id="prises-{cle}" disabled={production.running || late}
            title={late ? 'Récupère la demande en attente pour voir les prises.' : production.running ? 'Attends la fin de la production.' : undefined}
            onclick={() => (panneau = 'prises')}>Voir les prises ({prises + Number(!!src)})</Button>
        {/if}
      </div>
      {#if job.refs.length}<p class="text-xs text-fg-muted">Avec : {job.refs.map(production.refLabel).join(', ')}</p>{/if}
    {/if}
  {/if}
</section>
