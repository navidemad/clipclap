<script lang="ts">
import ExternalLink from '@lucide/svelte/icons/external-link';
import { ageTexte, detailSerie, etiquetteLangue, lienVideo, nombre, pourcent, vitesseTexte, vuesTexte } from '@/lib/radar';
import type { PistesRadar } from '@/lib/radarAnalyse';
import { radar } from '@/lib/radarEtat.svelte';
import { episode, GENRES } from '@/lib/radarLecture';
import { hint } from '../ui';
import Button from '../ui/Button.svelte';
import Dialog from '../ui/Dialog.svelte';
import Accroche from './Accroche.svelte';
import Avertissements from './Avertissements.svelte';
import GrandeCourbe from './GrandeCourbe.svelte';
import RadarAnalyse from './RadarAnalyse.svelte';
import Sortie from './Sortie.svelte';
import Suivre from './Suivre.svelte';
import TendanceBadge from './TendanceBadge.svelte';

// Tout ce que le Radar sait d'une vidéo, valeurs brutes comprises, pour décider sans quitter le Studio (R06).
let {
  adaptees,
  occupe,
  onadapter,
  onouvrir,
}: {
  adaptees: ReadonlyMap<string, string>;
  occupe: boolean;
  onadapter: (url: string, pistes?: PistesRadar) => void;
  onouvrir: (key: string) => void;
} = $props();
let dialog = $state<HTMLDialogElement>();
const l = $derived(radar.toutes.find((x) => x.video === radar.fiche));
// L'âge au jour du relevé, pas à la dernière mesure : une vidéo sortie du relevé continue de vieillir.
const age = $derived(l && radar.data ? (Date.parse(radar.data.date) - Date.parse(l.publication)) / 3600000 : 0);
const points = $derived(l ? (radar.series[l.video] ?? []) : []);
const projet = $derived(l ? adaptees.get(l.video) : undefined);
const lecture = $derived(l ? radar.lectures[l.video] : undefined);
const ep = $derived(episode(l?.legende));
const date = (t: number | string) =>
  new Date(t).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const fois = (n: number | null) => (n === null ? '—' : `×${n.toLocaleString('fr-FR', { maximumFractionDigits: n < 10 ? 1 : 0 })}`);
const mesures = $derived(
  l
    ? [
        ['Vues', vuesTexte(l.vues)],
        ['Vitesse récente', vitesseTexte(l)],
        ['Depuis la publication', vitesseTexte({ vitesse: l.moyenne, approx: l.approx })],
        ['Élan', fois(l.elan)],
        ['J’aime', pourcent(l.jaime, '%')],
        ['Partages', pourcent(l.partage, '‰')],
        ['Commentaires', pourcent(l.commentaire, '‰')],
        ['Par rapport à sa chaîne', fois(l.ecart)],
      ]
    : [],
);
$effect(() => {
  if (radar.fiche && dialog && !dialog.open) dialog.showModal();
});
let analyse = $state<RadarAnalyse>();
function adapter(url: string) {
  const pistes = analyse?.choix();
  dialog?.close();
  onadapter(url, pistes);
}
</script>

<Dialog width="wide" heading={l ? `@${l.auteur}` : 'Vidéo du Radar'} aria-labelledby="ficheRadar" bind:element={dialog} onclose={() => (radar.fiche = null)}>
  {#if l}
    <div class="grid gap-4">
      <div class="grid gap-1.5">
        <p class="{hint} tabular-nums">
          {etiquetteLangue(radar.profiles[l.auteur])} · publiée le {date(l.publication)}, il y a {ageTexte(age)}{l.duree ? ` · ${Math.floor(l.duree / 60)} min ${String(l.duree % 60).padStart(2, '0')} s` : ''}
        </p>
        {#if lecture?.resume}
          <div class="grid gap-1 rounded-card bg-card p-3">
            <p class="font-semibold [overflow-wrap:anywhere]">{lecture.resume}</p>
            <p class={hint}>Résumé de la légende par ChatGPT · {lecture.concept} · {GENRES[lecture.genre]}{ep ? ` · partie ${ep}` : ''}</p>
            <Avertissements liste={lecture.avertissements} />
          </div>
        {/if}
        <Accroche ligne={l} detail />
        {#if l.legende}<p class="whitespace-pre-line [overflow-wrap:anywhere]">{l.legende}</p>{/if}
        <div class="flex flex-wrap items-center gap-2">
          <Sortie ligne={l} />
          <TendanceBadge tendance={l.tendance} />
          {#if l.score !== null}<span class="text-xs font-semibold tabular-nums">Score {l.score}/100</span>{/if}
          {#each l.raisons as r (r)}<span class="rounded-full bg-accent/15 px-2 py-0.5 text-xs text-link">{r}</span>{/each}
        </div>
      </div>
      <dl class="grid grid-cols-4 gap-3">
        {#each mesures as [nom, valeur] (nom)}
          <div class="grid gap-0.5 rounded-card bg-card p-3"><dt class={hint}>{nom}</dt><dd class="text-lg font-semibold tabular-nums">{valeur}</dd></div>
        {/each}
      </dl>
      {#if points.length >= 2}
        <GrandeCourbe {points} />
        <details class="text-sm">
          <summary class="cursor-pointer text-link">Voir les {points.length} relevés</summary>
          <table class="mt-2 w-full text-right text-xs tabular-nums">
            <thead class="text-fg-muted"><tr><th scope="col" class="p-2 text-left">Relevé</th><th scope="col" class="p-2">Vues</th><th scope="col" class="p-2">Gain</th><th scope="col" class="p-2">Vitesse</th></tr></thead>
            <tbody>
              {#each detailSerie(points) as d (d.t)}
                <tr class="border-t border-border-subtle"><th scope="row" class="p-2 text-left font-normal">{date(d.t)}</th><td class="p-2">{nombre(d.vues)}</td><td class="p-2">{d.gain === null ? '—' : `+${nombre(d.gain)}`}</td><td class="p-2">{d.vitesse === null ? '—' : `${nombre(d.vitesse)}/h`}</td></tr>
              {/each}
            </tbody>
          </table>
        </details>
      {:else}
        <p class={hint}>Un seul relevé gardé sur cet ordinateur : la courbe apparaîtra au prochain passage de la collecte.</p>
      {/if}
      {#key radar.analyses[l.video]}<RadarAnalyse bind:this={analyse} video={l.video} adapter={!projet} />{/key}
      <div class="flex flex-wrap items-center gap-3">
        {#if projet}
          <Button variant="primary" onclick={() => { dialog?.close(); onouvrir(projet); }}>Ouvrir le projet</Button>
        {:else}
          <Button variant="primary" disabled={occupe} title={occupe ? 'Attends la fin de l’opération en cours.' : undefined} onclick={() => adapter(lienVideo(l))}>Adapter cette vidéo</Button>
        {/if}
        <Suivre video={l.video} />
        <a class="inline-flex items-center gap-1.5 text-sm text-link hover:underline" target="_blank" rel="noopener noreferrer" href={lienVideo(l)}>Voir sur TikTok<ExternalLink size={14} aria-hidden="true" /></a>
      </div>
    </div>
  {/if}
</Dialog>
