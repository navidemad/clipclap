<script lang="ts">
import { prixEnviron } from '@/lib/estimation';
import { type Job, production } from '@/lib/production.svelte';
import { estHiggsfield } from '@/lib/tabs';
import { sentenceStart } from '@/lib/text';

// Sous les actions d’un visuel, avant tout clic : ce que coûte une nouvelle version, puis ce que changer l’image retire du film.
let {
  job,
  id,
  cout,
  geste,
}: {
  job: Job;
  /** Pour `aria-describedby` du bouton qui relance. */
  id: string;
  cout: boolean;
  /** Boutons concernés. Vide dans une vignette : le coût seul. */
  geste: string;
} = $props();
const prix = $derived(
  estHiggsfield(production.site(job))
    ? `${sentenceStart(prixEnviron(job.duration ?? 0)) || 'Payant'} avec ${production.service(job)}`
    : `1 génération sur ${production.service(job)}`,
);
const perdu = $derived(
  geste && job.kind === 'image' && job.group === 'scene' && production.ready[job.out] ? production.suites(job) : undefined,
);
</script>

{#if cout}<p class="text-xs text-fg-muted" {id}>{geste ? `${geste} · ` : ''}{prix}</p>{/if}
{#if perdu}<p class="text-xs text-fg-muted">Si tu changes cette image · {perdu.retire} {perdu.ensuite}</p>{/if}
