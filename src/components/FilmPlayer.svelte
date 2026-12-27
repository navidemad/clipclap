<script lang="ts">
import { onDestroy } from 'svelte';
import { CADENCE } from '@/lib/coupe';
import { debuts, horloge as fmt, positionA } from '@/lib/frise';
import { type Mix, margeScene } from '@/lib/mix';
import { groupeA } from '@/lib/motsSousTitres';
import { musiques } from '@/lib/musiques.svelte';
import { cueAt, subtitleCues } from '@/lib/parse';
import { remplitCadre } from '@/lib/planMontage';
import { production } from '@/lib/production.svelte';
import BoutonLecture from './BoutonLecture.svelte';
import PhonePreview from './PhonePreview.svelte';
import ScenesFilm from './ScenesFilm.svelte';
import Storyboard from './Storyboard.svelte';
import Button from './ui/Button.svelte';

let {
  inline = false,
  frise = false,
  duree = !frise,
  habillage = !inline,
  mix = production.mix,
  selected = $bindable(),
  safe = $bindable(false),
  onscene,
}: {
  inline?: boolean;
  /** Une frise affiche déjà la durée et l’instant : le lecteur garde la place pour l’image. */
  frise?: boolean;
  /** Durées du film, sauf si l’écran les donne à côté */
  duree?: boolean;
  /** Montre l’interface de TikTok par-dessus le film */
  habillage?: boolean;
  /** Style des sous-titres à montrer, pendant qu’il se règle */
  mix?: Mix;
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
const starts = $derived(debuts(scenes.map((s) => s.dur)));
const total = $derived(scenes.reduce((a, s) => a + (s.dur || 0), 0));
const idx = $derived(
  Math.max(
    0,
    scenes.findIndex((s) => s.n === selected),
  ),
);
const scene = $derived(scenes[idx]);
// Partie de la vidéo que le film garde, en secondes de la vidéo
const debut = $derived((scene?.coupe?.debut ?? 0) / CADENCE);
const fin = $derived(scene?.coupe ? scene.coupe.fin / CADENCE : Infinity);
const t = $derived((starts[idx] ?? 0) + local);
const subtitle = $derived(cueAt(cues, t));
const groupes = $derived(mix.mots ? production.groupes(scenes, mix) : []);
const groupe = $derived(groupeA(groupes, t));
const media = (key: string) => (production.ready[key] ? production.urls[key] : '');
const jobOut = (id: string) => production.jobs.find((j) => j.id === id)?.out ?? '';
const vid = $derived(scene ? media(jobOut(`vid:${scene.n}`)) : '');
const img = $derived(scene ? media(jobOut(`img:${scene.n}`)) : '');
const readyVideos = $derived(scenes.filter((s) => media(jobOut(`vid:${s.n}`))).length);

// Le film met chaque prise au même niveau avec un gain constant. L’aperçu applique le même, demandé une fois par vidéo.
// Le volume d’une balise s’arrête à 1 : Web Audio permet de monter une prise trop faible.
let gains = $state<Record<string, number>>({});
const demandes = new Set<string>();
$effect(() => {
  const prises = scenes.map(({ n }) => ({ n, url: media(jobOut(`vid:${n}`)) })).filter(({ url }) => url && !demandes.has(url));
  for (const { url } of prises) demandes.add(url);
  if (P && prises.length) void mesurer(P.id, prises);
});
async function mesurer(projet: string, prises: { n: number; url: string }[]) {
  for (const { n, url } of prises) {
    // Sans mesure, la prise garde son niveau d’origine.
    const [gain] = (await window.studio.montage?.gains(projet, [n]).catch(() => undefined)) ?? [0];
    gains[url] = gain;
  }
}
let contexte: AudioContext | undefined;
const volumes = new WeakMap<HTMLVideoElement, GainNode>();
onDestroy(() => void contexte?.close());
$effect(() => {
  const gain = gains[vid];
  if (!videoEl || !gain) return;
  contexte ??= new AudioContext();
  let volume = volumes.get(videoEl);
  if (!volume) {
    volume = contexte.createGain();
    // Comme dans le film, un bruit bref est retenu au lieu de saturer.
    const limiteur = new DynamicsCompressorNode(contexte, { threshold: -2, knee: 0, ratio: 20, attack: 0.001, release: 0.05 });
    contexte.createMediaElementSource(videoEl).connect(volume).connect(limiteur).connect(contexte.destination);
    volumes.set(videoEl, volume);
  }
  volume.gain.value = 10 ** (gain / 20);
});

function go(i: number) {
  if (idx === i && videoEl) videoEl.currentTime = debut;
  selected = scenes[Math.max(0, Math.min(scenes.length - 1, i))]?.n;
  local = 0;
}
// Instant demandé dans une scène dont la vidéo n’est pas encore là
let depart: { n: number; temps: number } | undefined;
/** Instant du film, en secondes : la frise du montage le lit et le déplace. */
export const instant = () => t;
export function aller(vers: number) {
  const { index, temps } = positionA(
    scenes.map((s) => s.dur),
    vers,
  );
  const n = scenes[index]?.n;
  if (n === undefined) return;
  if (index !== idx) {
    depart = { n, temps };
    selected = n;
  } else if (videoEl) videoEl.currentTime = debut + temps;
  local = temps;
}
function next() {
  if (idx < scenes.length - 1) go(idx + 1);
  else {
    playing = false;
    go(0);
  }
}
function suivre(player: HTMLVideoElement) {
  if (player.ended) return;
  // Une image d’écran d’avance : la première image coupée ne doit pas apparaître.
  if (playing && player.currentTime >= fin - 1 / 60) next();
  else local = Math.max(0, player.currentTime - debut);
}
// La vidéo se place sur la première image gardée avant de s’afficher. Si les voix arrivent ou si la case change en cours
// de lecture, elle ne bouge que si elle se trouve dans un blanc.
$effect(() => {
  if (!videoEl) return;
  if (depart && Number(videoEl.dataset.scene) === depart.n) {
    videoEl.currentTime = debut + depart.temps;
    depart = undefined;
  } else if (videoEl.currentTime < debut || videoEl.currentTime >= fin) videoEl.currentTime = debut;
  local = Math.max(0, videoEl.currentTime - debut);
});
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
// Scène avec vidéo : la vidéo donne le temps et passe à la suivante en finissant, ou à la dernière image gardée
$effect(() => {
  const player = videoEl;
  if (!player || !playing) return;
  let current = true;
  void contexte?.resume();
  player.play().catch(() => {
    if (current) playing = false;
  });
  // timeupdate ne vient que quatre fois par seconde : trop peu pour suivre les mots.
  let image = requestAnimationFrame(function boucle() {
    image = requestAnimationFrame(boucle);
    suivre(player);
  });
  return () => {
    current = false;
    cancelAnimationFrame(image);
    player.pause();
  };
});
</script>
<svelte:window onfocusin={e=>{if(inline && e.target instanceof Element && e.target.closest('dialog, #detail details')) playing=false}}/>
{#if P}
<div class={inline?'grid gap-bloc':'grid grid-cols-[auto_minmax(0,1fr)] items-start gap-sections'}>
  <PhonePreview mix={{...mix, marginV: margeScene(mix, scene?.n)}} {subtitle} {groupe} temps={t} {safe} caption={production.state.publication?.description || P.title} sound={musiques.choisie(P.id)?.titre} chrome={habillage} barre={!inline} width={inline?'100%':340}>
    {#if vid}
      <!-- Deux scènes peuvent partager le même fichier, sans garder les mêmes images. -->
      {#key `${scene?.n} ${vid}`}
        <!-- Les sous-titres sont dessinés par l'aperçu, comme le montage les incruste -->
        <!-- svelte-ignore a11y_media_has_caption -->
        <video
          bind:this={videoEl}
          src={vid}
          data-scene={scene?.n}
          playsinline
          style:object-fit={bandes ? 'contain' : undefined}
          style:background={bandes ? 'black' : undefined}
          onloadedmetadata={(e) => {
            const { videoWidth, videoHeight } = e.currentTarget as HTMLVideoElement;
            bandes = !remplitCadre(videoWidth, videoHeight);
          }}
          ontimeupdate={(e) => suivre(e.currentTarget as HTMLVideoElement)}
          onended={next}
        ></video>
      {/key}
    {:else if img}
      <img src={img} alt="Image de départ de la scène {scene?.n}" />
    {:else}
      {#if scene}<Storyboard {scene} />{/if}
    {/if}
    <!-- « Lire le film », juste dessous, porte déjà le nom et le clavier. -->
    {#if inline}<BoutonLecture doublon {playing} onclick={() => (playing = !playing)} />{/if}
  </PhonePreview>
  <div class="grid content-start gap-4">
    <div class="grid gap-1 empty:hidden">
      {#if duree}<!-- Dans la colonne étroite, une durée par ligne : un point médian y resterait seul en bout de ligne. -->
      <p class="text-sm text-fg-muted">{#each production.durationSummary.split(' · ') as morceau, i (morceau)}{#if i}<span class={inline ? 'sr-only' : ''}>{' · '}</span>{/if}<span class={inline ? 'block' : 'whitespace-nowrap'}>{morceau}</span>{/each}</p>
      {/if}
      {#if inline && !frise}
        <p class="text-sm text-fg-muted tabular-nums">Scène {idx+1} sur {scenes.length} · {fmt(t)} / {fmt(total)}</p>
      {:else if !inline}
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
    <ScenesFilm courante={idx} onchoisir={go} scenes={scenes.map((s, i) => ({ n: s.n, title: s.title, debut: starts[i], video: !!media(jobOut(`vid:${s.n}`)), image: !!media(jobOut(`img:${s.n}`)) }))} />
    <label class="flex min-h-11 items-center gap-2 text-sm"
      ><input type="checkbox" class="size-5 accent-link" bind:checked={safe} /> Montrer les zones que l'application recouvre</label
    >
    <p class="text-xs text-fg-muted">
      Sous-titres placés comme dans le montage. Zones approximatives : textes et visages importants restent hors du rouge.
    </p>
    {/if}
  </div>
  </div>
{/if}
