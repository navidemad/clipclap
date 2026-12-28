<script lang="ts">
import Copy from '@lucide/svelte/icons/copy';
import { tick } from 'svelte';
import { type Job, production, projects } from '@/lib/production.svelte';
import AvisImage from '../AvisImage.svelte';
import EtatVisuel from '../EtatVisuel.svelte';
import JobActions from '../JobActions.svelte';
import TakeHistory from '../TakeHistory.svelte';
import Thumb from '../Thumb.svelte';
import { card, carteListe, fieldInline, sectionHead } from '../ui';
import Button from '../ui/Button.svelte';
import Relecture from './Relecture.svelte';

// Planches des personnages : l’onglet Planches, et lui seul. L’étape Images ne les répète pas.
let {
  chars,
  reuse,
  late,
  onview,
}: {
  chars: Job[] /** Proposer de copier les planches d'un autre film */;
  reuse: boolean;
  late: boolean;
  onview: (src: string, video: boolean) => void;
} = $props();
let source = $state('');
// Reprendre une ancienne planche annule un remplacement : possible aussi pendant que le reste se refait.
let prises = $state<Job>();
async function fermer() {
  const job = prises;
  prises = undefined;
  await tick();
  if (job) (document.getElementById(`prises-${job.out}`) ?? document.getElementById(`action-${job.id}`))?.focus();
}
const missing = $derived(new Set(chars.filter((j) => !production.ready[j.out]).map((j) => j.out)));
const previous = $derived(
  projects.list.filter((item) => item.key !== `pkg:${production.pkg?.id}` && item.sheets?.some((key) => missing.has(key))),
);
const legacy = $derived(projects.sharedSheets.some((key) => missing.has(key)));
const available = $derived(source === 'legacy' ? legacy : previous.some((item) => item.key === 'pkg:' + source));
</script>

{#if chars.length}
  <section aria-labelledby="tChars" class="grid gap-bloc">
    <div class={sectionHead}>
      <h2 id="tChars" tabindex="-1" class="text-lg font-semibold">Personnages</h2>
      <p class="text-sm text-fg-muted">Chaque film garde ses propres planches.</p>
    </div>
    <Relecture groupe="planches" />
    {#if reuse && missing.size && !previous.length && !legacy}
      <p class="text-sm text-fg-muted">Tu pourras réutiliser ces planches dans tes prochains films si les personnages gardent le même nom.</p>
    {:else if reuse && missing.size}
      <details>
        <summary class="w-fit cursor-pointer text-sm font-semibold text-link">Réutiliser les planches d’un autre film</summary>
        <div class="mt-2 flex flex-wrap items-center gap-3">
          <label class="text-sm">Copier les planches manquantes depuis
            <select class="{fieldInline} max-w-80" bind:value={source}>
              <option value="">Choisis un film</option>
              {#each previous as item (item.key)}
                <option value={item.key.slice(4)}>{item.title} · {item.origin}</option>
              {/each}
              {#if legacy}<option value="legacy">Anciennes planches partagées</option>{/if}
            </select>
          </label>
          {#if available && !production.running}
            <Button size="sm" onclick={() => production.copySheets(source)}><Copy size={16} aria-hidden="true" />Copier les planches de même nom</Button>
          {/if}
        </div>
      </details>
    {/if}
    {#if prises}<div class="{card}"><TakeHistory job={prises} onclose={fermer} /></div>{/if}
    <!-- La planche d’abord, en grand : trois à six personnages tiennent sur une ligne. -->
    <div class="flex flex-wrap gap-cartes">
      {#each chars as j (j.id)}
        <article id="job-{j.id}" class="{carteListe} flex max-w-80 min-w-0 grow basis-[230px] flex-col gap-bloc">
          <!-- L’état est posé à cheval sur le bord haut de l’image. Le fond de la carte cache le trait sous l’étiquette, dont la couleur est translucide. -->
          <div class="relative mt-bloc [&>button]:w-full">
            <Thumb job={j} {onview} />
            <div class="pointer-events-none absolute inset-x-0 top-0 flex -translate-y-1/2 justify-center"><span class="flex rounded-full bg-card"><EtatVisuel job={j} avecAvis /></span></div>
          </div>
          <div class="flex min-w-0 flex-col gap-2 [overflow-wrap:anywhere]">
            <JobActions awaitingResult={late} job={j} forme="carte" onpanneau={(_, job) => (prises = job)}>
              <div class="grid min-w-0 flex-1 gap-1">
                <h3 class="font-semibold">{j.name}</h3>
                {#if j.description}<p class="line-clamp-4 min-h-[2lh] text-xs text-fg-muted" title={j.description}>{j.description}</p>{/if}
              </div>
            </JobActions>
            <AvisImage job={j} carte />
          </div>
        </article>
      {/each}
    </div>
  </section>
{/if}
