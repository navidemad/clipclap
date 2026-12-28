<script lang="ts">
import ExternalLink from '@lucide/svelte/icons/external-link';
import { COMPAREES_MIN } from '@/lib/analyseTikTok';
import type { VideoTikTok } from '@/lib/platform/tiktok';
import { chrono, nombre } from '@/lib/radar';
import { videosTikTok } from '@/lib/videosTikTok.svelte';
import { hint } from '../ui';
import Button from '../ui/Button.svelte';
import AnalyseVideo from './AnalyseVideo.svelte';
import VerdictTikTok from './VerdictTikTok.svelte';

const PAS = 50;
let { videos }: { videos: VideoTikTok[] } = $props();
let visibles = $state(PAS);
let ouverte = $state<string>();
const choisie = $derived(videos.find((v) => v.id === ouverte));
const titres = $derived(new Map(videosTikTok.films.map((f) => [f.key, f.title])));
const date = (ms: number) => new Date(ms).toLocaleDateString('fr-FR');
</script>

<div class="grid gap-1">
  <h3 class="text-lg font-semibold">Tes vidéos publiques</h3>
  {#if videos.length}<p class={hint}>ClipClap reconnaît tes films et compare chaque vidéo à tes autres vidéos récentes. Il lui faut {COMPAREES_MIN + 1} vidéos publiées depuis plus d’un jour.</p>{/if}
</div>
{#if videos.length}
  <!-- svelte-ignore a11y_no_noninteractive_tabindex (défilement clavier du tableau) -->
  <div class="overflow-x-auto rounded-card border border-border-subtle bg-card" tabindex="0" role="region" aria-label="Tes vidéos publiques">
    <table class="w-full text-right text-sm tabular-nums">
      <thead class="text-xs text-fg-muted">
        <tr>
          <th scope="col" class="p-3 text-left font-semibold">Vidéo</th>
          <th scope="col" class="p-3 text-left font-semibold">Film</th>
          {#each ['Publiée le', 'Durée', 'Vues', 'J’aime', 'Commentaires', 'Partages', 'Analyse'] as titre (titre)}<th scope="col" class="p-3 font-semibold">{titre}</th>{/each}
        </tr>
      </thead>
      <tbody>
        {#each videos.slice(0, visibles) as v (v.id)}
          {const lien = $derived(videosTikTok.liens[v.id])}
          {const film = $derived(titres.get(lien?.film ?? ''))}
          <tr class="border-t border-border-subtle hover:bg-card-hover">
            <th scope="row" class="max-w-0 min-w-panneau-fixe w-full p-3 text-left font-normal">
              {#if v.lien}
                <a class="flex items-center gap-2 text-link hover:underline" target="_blank" rel="noopener noreferrer" href={v.lien} title={v.titre}>
                  <span class="truncate">{v.titre || 'Sans description'}</span><ExternalLink size={14} class="shrink-0" aria-hidden="true" />
                </a>
              {:else}<span class="block truncate" title={v.titre}>{v.titre || 'Sans description'}</span>{/if}
            </th>
            <td class="max-w-panneau-fixe p-3 text-left">
              {#if film}<span class="block truncate" title={film}>{film}</span>{#if !lien?.sur}<span class="text-xs text-warning">! À confirmer</span>{/if}
              {:else}<span class="text-fg-muted">—</span>{/if}
            </td>
            <td class="p-3 whitespace-nowrap">{date(v.creee)}</td>
            <td class="p-3">{v.duree === null ? '—' : chrono(v.duree)}</td>
            <td class="p-3 font-semibold">{nombre(v.vues)}</td>
            <td class="p-3">{nombre(v.likes)}</td>
            <td class="p-3">{nombre(v.commentaires)}</td>
            <td class="p-3">{nombre(v.partages)}</td>
            <td class="p-3">
              <div class="flex items-center justify-end gap-2">
                <VerdictTikTok analyse={videosTikTok.analyses[v.id]} />
                <Button size="sm" aria-haspopup="dialog" aria-label="Analyse · {v.titre || date(v.creee)}" onclick={() => (ouverte = v.id)}>Détail</Button>
              </div>
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
  {#if videos.length > visibles}<div><Button onclick={() => (visibles += PAS)}>Afficher {Math.min(PAS, videos.length - visibles)} vidéos de plus</Button></div>{/if}
{:else}
  <p>Aucune vidéo publique sur ce compte. Publie ton premier film, puis actualise.</p>
{/if}
{#if choisie}{#key choisie.id}<AnalyseVideo video={choisie} onfermer={() => (ouverte = undefined)} />{/key}{/if}
