<script lang="ts">
import type { ComponentProps, Snippet } from 'svelte';
import { rythmeDuFilm } from '@/lib/dialogueCheck';
import { production } from '@/lib/production.svelte';
import { qualitySummary } from '@/lib/quality';
import { settings } from '@/lib/settings.svelte';
import type QualityReview from '../QualityReview.svelte';
import Raccords from './Raccords.svelte';
import ReglageMixage from './ReglageMixage.svelte';

// Étape Animation (DESIGN.md, « Outils du film ») : on y vient générer les vidéos. Le reste attend dans un volet,
// mais son titre dit ce qui mérite un regard avant de payer.
let {
  clips,
  mixage = $bindable(),
  children,
}: { clips: ComponentProps<typeof QualityReview>['clips']; mixage: boolean; children: Snippet } = $props();
const film = $derived(production.pkg);
const ecarts = $derived(
  rythmeDuFilm(film?.scenes ?? [], !!film?.id && settings.pausedFilms.includes(film.id)).filter((r) => r.issues.length).length,
);
const flagged = $derived(qualitySummary(clips).flagged);
const alertes = $derived(
  [
    ecarts && `${ecarts} scène${ecarts > 1 ? 's' : ''} hors du rythme conseillé`,
    flagged && `${flagged} vidéo${flagged > 1 ? 's' : ''} à vérifier`,
  ].filter(Boolean),
);
// « Voir les fichiers du film » mène ici : une copie à terminer ne reste pas cachée.
let ouvert = $derived(!!production.state.copyMissing);
</script>

<details class="col-start-1 min-w-0" bind:open={ouvert}>
  <summary class="cursor-pointer text-sm font-semibold">Dialogues, sous-titres et fichiers{#if alertes.length}<span class="font-normal text-warning">{` · ${alertes.join(' · ')}`}</span>{/if}</summary>
  <div class="mt-bloc grid min-w-0 gap-cartes">
    <Raccords scenes={production.timeline} />
    <ReglageMixage bind:open={mixage} />
    {@render children()}
  </div>
</details>
