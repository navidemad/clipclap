<script lang="ts">
import Pause from '@lucide/svelte/icons/pause';
import Play from '@lucide/svelte/icons/play';
import { envelope, pauseChoices } from '@/lib/audioCues';
import { decodeMono } from '@/lib/speech';
import { timeLabel } from '@/lib/text';
import type { Timing } from '@/lib/timing';
import { fieldInline } from './ui';
import Button from './ui/Button.svelte';

let {
  url,
  duration,
  times = $bindable(),
  edge = $bindable(0),
  onchange,
  disabled = false,
  demo = false,
}: { edge?: number; onchange?: () => void; url?: string; duration: number; times: Timing[]; disabled?: boolean; demo?: boolean } = $props();
let levels = $state.raw<number[]>([]);
let player = $state<HTMLAudioElement>();
let message = $state('');
const pauses = $derived(pauseChoices(levels, duration));
const boundary = $derived(Math.max(1, Math.min(times.length - 1, Math.ceil(edge / 2))));
function applyPause(p: { start: number; end: number }) {
  times = times.map((t, i) => (i === boundary - 1 ? { ...t, end: p.end } : i === boundary ? { ...t, start: p.start } : t));
  edge = boundary * 2;
  onchange?.();
  play();
}
$effect(() => {
  const position = from;
  if (loop && player) player.currentTime = position;
});
let loop = $state(false);
const point = $derived(times[Math.floor(edge / 2)]?.[edge % 2 ? 'end' : 'start'] ?? 0);
const from = $derived(Math.max(0, point - 0.8));
const to = $derived(Math.min(duration, point + 0.8));
const bars = $derived.by(() => {
  const peak = levels.reduce((a, b) => Math.max(a, b), 0.001);
  return levels.map((v, i) => 'M' + i + ' ' + (50 - (48 * v) / peak) + 'v' + (96 * v) / peak).join(' ');
});
$effect(() => {
  if (demo || !url) return;
  const ctrl = new AbortController();
  fetch(url, { signal: ctrl.signal })
    .then((r) => r.blob())
    .then(decodeMono)
    .then((pcm) => {
      if (!ctrl.signal.aborted) levels = envelope(pcm);
    })
    .catch(() => {
      if (!ctrl.signal.aborted) message = 'Forme d’onde indisponible. Tu peux toujours saisir les temps.';
    });
  return () => ctrl.abort();
});
function play() {
  if (!player) return;
  player.currentTime = from;
  loop = true;
  player.play().catch(() => {
    loop = false;
    message = 'Lecture impossible. Vérifie le son de cette scène.';
  });
}
</script>
<div class="grid min-w-0 gap-1">
  <div class="relative h-12 overflow-hidden rounded-md bg-sunk">
    <svg aria-hidden="true" class="h-full w-full text-fg-muted" viewBox="0 0 {demo?100:levels.length||1} 100" preserveAspectRatio="none">
      <path d={demo?'M0 50L8 30L15 91L23 10L32 51H46L52 20L65 82L78 25L89 50H100':bars} stroke="currentColor" fill="none"/>
    </svg>
    {#each pauses as p (p.start)}<div class="absolute inset-y-0 border-x border-link bg-accent/20" style:left={100*p.end/duration+'%'} style:width={100*(p.start-p.end)/duration+'%'}></div>{/each}
    {#each times as t,i (i)}
      <div class="absolute inset-y-0 border-x border-accent bg-accent/20" style:left={100*t.start/duration+'%'} style:width={Math.max(0,100*(t.end-t.start)/duration)+'%'}></div>
    {/each}
    <div class="absolute inset-y-0 w-0.5 bg-spark" style:left={100*point/duration+'%'}></div>
  </div>
  <div class="flex flex-wrap items-center gap-2">
    <label>Repère <select class={fieldInline} bind:value={edge} {disabled}>
      {#each times as _,i (i)}
        <option value={2*i}>Début {i+1}</option><option value={2*i+1}>Fin {i+1}</option>
      {/each}
    </select></label>
    <span class="tabular-nums">{timeLabel(point)} s</span>
    {#if url}
      <audio bind:this={player} src={url} preload="metadata" ontimeupdate={()=>{if(loop&&player&&player.currentTime>=to)player.currentTime=from}} onended={()=>{if(loop)play()}}></audio>
      <Button size="sm" onclick={()=>{if(loop){loop=false;player?.pause()}else play()}}>{#if loop}<Pause size={16} aria-hidden="true" />Arrêter la boucle{:else}<Play size={16} aria-hidden="true" />Écouter autour du repère{/if}</Button>
    {/if}
  </div>
  {#if times.length>1&&pauses.length}
    <details class="text-xs"><summary class="cursor-pointer text-link">Pauses détectées ({pauses.length}) · phrases {boundary} et {boundary+1}</summary>
    <p>Choisis la coupure à essayer en boucle. Enregistre si elle convient.</p>
    <div class="flex flex-wrap gap-1">{#each pauses as p (p.start)}
    <Button size="sm" disabled={disabled||p.end<=times[boundary-1].start||p.start>=times[boundary].end} onclick={()=>applyPause(p)}>Essayer {timeLabel(p.end)} – {timeLabel(p.start)} s</Button>
    {/each}</div></details>
  {/if}
  <input aria-valuetext={timeLabel(point)+' secondes'} type="range" class="w-full accent-spark" aria-label="Déplacer le repère sélectionné" {disabled} min="0" max={duration} step="0.01" value={point} oninput={e=>{
    onchange?.();const value=e.currentTarget.valueAsNumber;
    times=times.map((t,i)=>i===Math.floor(edge/2)?{...t,[edge%2?'end':'start']:value}:t);
    if(loop&&player)player.currentTime=Math.max(0,e.currentTarget.valueAsNumber-0.8);
  }}/>
  {#if message}<p class="text-xs text-warning">{message}</p>{/if}
</div>
