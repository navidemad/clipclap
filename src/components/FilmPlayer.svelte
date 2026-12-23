<script lang="ts">
import Check from '@lucide/svelte/icons/check';
import { groupeA } from '@/lib/motsSousTitres';
import { cueAt, subtitleCues } from '@/lib/parse';
import { remplitCadre } from '@/lib/planMontage';
import { production } from '@/lib/production.svelte';
import PhonePreview from './PhonePreview.svelte';
import Storyboard from './Storyboard.svelte';
import Button from './ui/Button.svelte';

let {
  inline = false,
  selected = $bindable(),
  safe = $bindable(false),
  onscene,
}: {
  inline?: boolean;
  selected?: number;
  safe?: boolean;
  onscene?: (n: number) => void;
} = $props();
let playing = $state(false);
// Temps écoulé dans la scène en cours, en secondes
let local = $derived.by(() => {
  void selected;
  return 0;
});
let videoEl = $state<HTMLVideoElement>();
// Comme dans le film : une vidéo loin du 9:16 reste entière, entre deux bandes noires
let bandes = $state(false);

const P = $derived(production.pkg);
const scenes = $derived(production.timeline);
const cues = $derived(subtitleCues(scenes));
const starts = $derived(scenes.map((_, i) => scenes.slice(0, i).reduce((a, s) => a + (s.dur || 0), 0)));
const total = $derived(scenes.reduce((a, s) => a + (s.dur || 0), 0));
const idx = $derived(
  Math.max(
    0,
    scenes.findIndex((s) => s.n === selected),
  ),
);
const scene = $derived(scenes[idx]);
const t = $derived((starts[idx] ?? 0) + local);
const subtitle = $derived(cueAt(cues, t));
const groupes = $derived(production.mix.mots ? production.groupes(scenes) : []);
const groupe = $derived(groupeA(groupes, t));
const media = (key: string) => (production.ready[key] ? production.urls[key] : '');
const jobOut = (id: string) => production.jobs.find((j) => j.id === id)?.out ?? '';
const vid = $derived(scene ? media(jobOut(`vid:${scene.n}`)) : '');
const img = $derived(scene ? media(jobOut(`img:${scene.n}`)) : '');
const readyVideos = $derived(scenes.filter((s) => media(jobOut(`vid:${s.n}`))).length);

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function go(i: number) {
  if (idx === i && videoEl) videoEl.currentTime = 0;
  selected = scenes[Math.max(0, Math.min(scenes.length - 1, i))]?.n;
  local = 0;
}
function next() {
  if (idx < scenes.length - 1) go(idx + 1);
  else {
    playing = false;
    go(0);
  }
}
// Scène sans vidéo : une horloge avance le temps pendant sa durée
$effect(() => {
  if (!playing || vid || !scene) return;
  const dur = scene.dur || 1;
  const timer = setInterval(() => {
    local += 0.1;
    if (local >= dur) next();
  }, 100);
  return () => clearInterval(timer);
});
// Scène avec vidéo : la vidéo donne le temps et passe à la suivante en finissant
$effect(() => {
  const player = videoEl;
  if (!player || !playing) return;
  let current = true;
  player.play().catch(() => {
    if (current) playing = false;
  });
  // timeupdate ne vient que quatre fois par seconde : trop peu pour suivre les mots.
  let image = requestAnimationFrame(function suivre() {
    if (!player.ended) local = player.currentTime;
    image = requestAnimationFrame(suivre);
  });
  return () => {
    current = false;
    cancelAnimationFrame(image);
    player.pause();
  };
});
// Le lecteur suit les sauts de scène. Dans l’aperçu seul, les répliques
// estiment les passages parlés. Au rendu, FFmpeg mesure le son réel.
let music = $state<HTMLAudioElement>();
let musicError = $state(false);
$effect(() => {
  if (!production.mix.music || !production.mix.volume) return;
  let active = true;
  let url = '';
  const player = new Audio();
  player.loop = true;
  musicError = false;
  production
    .track()
    .then((blob) => {
      if (!active) return;
      url = URL.createObjectURL(blob);
      player.src = url;
      music = player;
    })
    .catch(() => {
      if (active) musicError = true;
    });
  return () => {
    active = false;
    player.pause();
    music = undefined;
    if (url) URL.revokeObjectURL(url);
  };
});
$effect(() => {
  const player = music;
  if (!player || !playing) return;
  let active = true;
  player.play().catch(() => {
    if (active) musicError = true;
  });
  return () => {
    active = false;
    player.pause();
  };
});
$effect(() => {
  if (!music) return;
  const { volume, duck, fade } = production.mix;
  const factor = fade ? Math.max(0, Math.min(1, t, total - t)) : 1;
  music.volume = (volume / 100) * factor * (duck && subtitle ? 0.35 : 1);
  if (music.duration > 0 && Math.abs(music.currentTime - (t % music.duration)) > 0.35) music.currentTime = t % music.duration;
});
</script>
<svelte:window onfocusin={e=>{if(inline && e.target instanceof Element && e.target.closest('dialog, #detail details')) playing=false}}/>
{#if P}
<div class={inline?'grid gap-3':'grid grid-cols-[auto_minmax(0,1fr)] items-start gap-6'}>
  <PhonePreview mix={production.mix} {subtitle} {groupe} temps={t} {safe} caption={P.title} chrome={!inline} width={inline?232:340}>
    {#if vid}
      {#key vid}
        <!-- Les sous-titres sont dessinés par l'aperçu, comme le montage les incruste -->
        <!-- svelte-ignore a11y_media_has_caption -->
        <video
          bind:this={videoEl}
          src={vid}
          playsinline
          style:object-fit={bandes ? 'contain' : undefined}
          style:background={bandes ? 'black' : undefined}
          onloadedmetadata={(e) => {
            const { videoWidth, videoHeight } = e.currentTarget as HTMLVideoElement;
            bandes = !remplitCadre(videoWidth, videoHeight);
          }}
          ontimeupdate={(e) => (local = (e.currentTarget as HTMLVideoElement).currentTime)}
          onended={next}
        ></video>
      {/key}
    {:else if img}
      <img src={img} alt="Image de départ de la scène {scene?.n}" />
    {:else}
      {#if scene}<Storyboard {scene} />{/if}
    {/if}
  </PhonePreview>
  <div class="grid content-start gap-4">
    <div class="grid gap-1">
      {#if production.mix.music && production.mix.volume}<p class="text-xs text-fg-muted">{musicError?'Musique indisponible. Vérifie le fichier.':'Musique · aperçu du volume avant le mixage final'}</p>{/if}
      <p class="text-sm text-fg-muted">{production.durationSummary}</p>
      {#if inline}
        <p class="text-sm text-fg-muted tabular-nums">Scène {idx+1} sur {scenes.length} · {fmt(t)} / {fmt(total)}</p>
      {:else}
      <p class="text-lg font-semibold wrap-anywhere">Scène {scene?.n} sur {scenes.length} : {scene?.title}</p>
      <p class="text-sm text-fg-muted tabular-nums">{fmt(t)} / {fmt(total)}, {readyVideos} vidéo{readyVideos > 1 ? 's' : ''} prête{readyVideos > 1 ? 's' : ''} sur {scenes.length}</p>
      {/if}
      {#if scene && !vid}
        <p class="text-sm text-warning">{img ? "Pas encore de vidéo : l'image de départ s'affiche pendant la durée de la scène." : 'Storyboard provisoire · Les répliques suivent la durée prévue.'}</p>
      {/if}
    </div>
    <div class="flex items-center gap-2 {inline?'order-first':''}">
      <Button disabled={idx === 0} title={idx === 0 ? "C'est la première scène" : undefined} onclick={() => go(idx - 1)} aria-label="Scène précédente">{inline?'←':'Scène précédente'}</Button>
      <Button variant={inline?"secondary":"primary"} onclick={() => (playing = !playing)}>{playing ? 'Pause' : 'Lire le film'}</Button>
      <Button disabled={idx >= scenes.length - 1} title={idx >= scenes.length - 1 ? "C'est la dernière scène" : undefined} onclick={() => go(idx + 1)} aria-label="Scène suivante">{inline?'→':'Scène suivante'}</Button>
    </div>
    {#if onscene && scene}
      <!-- Un défaut repéré ici se corrige dans Produire : on y arrive sur la bonne scène, l'aperçu reprendra au même endroit -->
      <Button
        variant="ghost" size="sm" class="justify-self-start"
        onclick={() => {
          const n = scene.n;
          onscene(n);
        }}>Travailler sur la scène {scene.n}</Button>
    {/if}
    {#if !inline}
    <ol class="grid gap-1" aria-label="Scènes du film">
      {#each scenes as s, i (s.n)}
        <li>
          <button
            type="button"
            aria-current={i === idx ? 'true' : undefined}
            class="flex w-full items-baseline gap-3 rounded-md px-2 py-1.5 text-left text-sm {i === idx ? 'bg-accent-soft' : 'hover:bg-sunk'}"
            onclick={() => go(i)}
          >
            <span class="w-16 shrink-0 text-fg-muted tabular-nums">{fmt(starts[i])}</span>
            <span class="min-w-0 grow truncate">Scène {s.n} : {s.title}</span>
            <span class="text-xs text-fg-muted">{#if media(jobOut(`vid:${s.n}`))}vidéo <Check size={14} class="inline" aria-hidden="true" />{:else}{media(jobOut(`img:${s.n}`)) ? 'image seule' : 'storyboard'}{/if}</span>
          </button>
        </li>
      {/each}
    </ol>
    <label class="flex min-h-11 items-center gap-2.5 text-sm"
      ><input type="checkbox" class="size-5 accent-link" bind:checked={safe} /> Montrer les zones que l'application recouvre</label
    >
    <p class="text-xs text-fg-muted">
      Sous-titres placés comme dans le montage. Zones approximatives : textes et visages importants restent hors du rouge.
    </p>
    {/if}
  </div>
  </div>
{/if}
