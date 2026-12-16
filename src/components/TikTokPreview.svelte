<script lang="ts">
import Check from '@lucide/svelte/icons/check';
/* Aperçu TikTok : le film monté scène après scène dans un écran de téléphone, avec les sous-titres
   du montage, ou la miniature telle qu'elle apparaîtra sur le profil. Une scène sans vidéo montre son
   image de départ pendant sa durée, une scène sans rien un cadre vide : on juge le rythme avant la fin. */
import { cueAt, subtitleCues } from '@/lib/parse';
import { production } from '@/lib/production.svelte';
import PhonePreview from './PhonePreview.svelte';
import { btn, btnPri, btnQuiet, btnSm } from './ui';

// onscene : quitter l'aperçu pour travailler sur la scène qu'on regarde
let { open = $bindable(false), onscene }: { open: boolean; onscene?: (n: number) => void } = $props();
let dlg: HTMLDialogElement;
let mode = $state<'film' | 'mini'>('film');
let safe = $state(false);
let idx = $state(0);
let playing = $state(false);
// Temps écoulé dans la scène en cours, en secondes
let local = $state(0);
let videoEl = $state<HTMLVideoElement>();

$effect(() => {
  if (open && !dlg.open) dlg.showModal();
  if (!open && dlg.open) dlg.close();
});

const P = $derived(production.pkg);
const scenes = $derived(production.timeline);
const cues = $derived(subtitleCues(scenes));
const starts = $derived(scenes.map((_, i) => scenes.slice(0, i).reduce((a, s) => a + (s.dur || 0), 0)));
const total = $derived(scenes.reduce((a, s) => a + (s.dur || 0), 0));
const scene = $derived(scenes[idx]);
const t = $derived((starts[idx] ?? 0) + local);
const subtitle = $derived(cueAt(cues, t));
const media = (key: string) => (production.ready[key] ? production.urls[key] : '');
const jobOut = (id: string) => production.jobs.find((j) => j.id === id)?.out ?? '';
const vid = $derived(scene ? media(jobOut(`vid:${scene.n}`)) : '');
const img = $derived(scene ? media(jobOut(`img:${scene.n}`)) : '');
const mini = $derived(media(jobOut('mini')));
const readyVideos = $derived(scenes.filter((s) => media(jobOut(`vid:${s.n}`))).length);

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function go(i: number) {
  if (idx === i && videoEl) videoEl.currentTime = 0;
  idx = Math.max(0, Math.min(scenes.length - 1, i));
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
  if (!open || mode !== 'film' || !playing || vid || !scene) return;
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
  if (!player || !playing || !open || mode !== 'film') return;
  let current = true;
  player.play().catch(() => {
    if (current) playing = false;
  });
  return () => {
    current = false;
    player.pause();
  };
});
// Le lecteur suit les sauts de scène. Dans l’aperçu seul, les répliques
// estiment les passages parlés. Au rendu, FFmpeg mesure le son réel.
let music = $state<HTMLAudioElement>();
let musicError = $state(false);
$effect(() => {
  if (!open || mode !== 'film' || !production.mix.music || !production.mix.volume) return;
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
  if (!player || !playing || !open || mode !== 'film') return;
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
function close() {
  playing = false;
  open = false;
}
</script>

<dialog
  bind:this={dlg}
  onclose={close}
  aria-labelledby="tTik"
  class="m-auto w-full max-w-[880px] rounded-2xl bg-raised p-0 text-fg shadow-2xl backdrop:bg-black/60"
>
  <div class="grid gap-5 p-6">
    <div class="flex items-center gap-3">
      <h2 id="tTik" class="font-display text-lg font-bold">Aperçu TikTok</h2>
      <div class="flex rounded-md bg-sunk p-1" role="group" aria-label="Que montrer">
        {#each [['film', 'Le film'], ['mini', 'La miniature']] as const as [m, name] (m)}
          <button
            type="button"
            aria-pressed={mode === m}
            class="min-h-9 rounded-sm px-3 text-sm font-semibold {mode === m ? 'bg-raised text-fg' : 'text-fg-muted'}"
            onclick={() => {
              mode = m;
              playing = false;
            }}>{name}</button
          >
        {/each}
      </div>
      <span class="grow"></span>
      <button type="button" class={btn} onclick={close}>Fermer</button>
    </div>

    {#if !P}
      <p class="text-fg-muted">Importe ou génère d'abord un package.</p>
    {:else if mode === 'film'}
      <div class="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-6">
        <PhonePreview mix={production.mix} {subtitle} {safe} caption={P.title} chrome>
          {#if vid}
            {#key vid}
              <!-- Les sous-titres sont dessinés par l'aperçu, comme le montage les incruste -->
              <!-- svelte-ignore a11y_media_has_caption -->
              <video
                bind:this={videoEl}
                src={vid}
                playsinline
                ontimeupdate={(e) => (local = (e.currentTarget as HTMLVideoElement).currentTime)}
                onended={next}
              ></video>
            {/key}
          {:else if img}
            <img src={img} alt="Image de départ de la scène {scene?.n}" />
          {:else}
            <div class="grid size-full place-items-center text-center text-sm text-fg-muted">Scène {scene?.n}<br />à venir</div>
          {/if}
        </PhonePreview>

        <div class="grid content-start gap-4">
          <div class="grid gap-1">
            {#if production.mix.music && production.mix.volume}<p class="text-xs text-fg-muted">{musicError?'Musique indisponible. Vérifie le fichier.':'Musique · aperçu du volume avant le mixage final'}</p>{/if}
            <p class="text-lg font-semibold">Scène {scene?.n} sur {scenes.length} : {scene?.title}</p>
            <p class="text-sm text-fg-muted tabular-nums">{fmt(t)} / {fmt(total)}, {readyVideos} vidéo{readyVideos > 1 ? 's' : ''} prête{readyVideos > 1 ? 's' : ''} sur {scenes.length}</p>
            {#if scene && !vid}
              <p class="text-sm text-warning">{img ? "Pas encore de vidéo : l'image de départ s'affiche pendant la durée de la scène." : 'Ni image ni vidéo pour cette scène.'}</p>
            {/if}
          </div>
          <div class="flex items-center gap-2">
            <button type="button" class={btn} disabled={idx === 0} title={idx === 0 ? "C'est la première scène" : undefined} onclick={() => go(idx - 1)}>Scène précédente</button>
            <button type="button" class={btnPri} onclick={() => (playing = !playing)}>{playing ? 'Pause' : 'Lire le film'}</button>
            <button type="button" class={btn} disabled={idx >= scenes.length - 1} title={idx >= scenes.length - 1 ? "C'est la dernière scène" : undefined} onclick={() => go(idx + 1)}>Scène suivante</button>
          </div>
          {#if onscene && scene}
            <!-- Un défaut repéré ici se corrige dans Produire : on y arrive sur la bonne scène, l'aperçu reprendra au même endroit -->
            <button
              type="button"
              class="{btnQuiet} {btnSm} justify-self-start"
              onclick={() => {
                const n = scene.n;
                close();
                onscene(n);
              }}>Travailler sur la scène {scene.n}</button
            >
          {/if}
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
                  <span class="text-xs text-fg-muted">{#if media(jobOut(`vid:${s.n}`))}vidéo <Check size={14} class="inline" aria-hidden="true" />{:else}{media(jobOut(`img:${s.n}`)) ? 'image seule' : 'à venir'}{/if}</span>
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
        </div>
      </div>
    {:else}
      <div class="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-6">
        <PhonePreview {safe} caption={P.title} chrome>
          {#if mini}<img src={mini} alt="Miniature du film" />{:else}<div class="grid size-full place-items-center text-sm text-fg-muted">Miniature à venir</div>{/if}
        </PhonePreview>
        <div class="grid content-start gap-3">
          <p class="text-lg font-semibold">Sur ton profil</p>
          <p class="text-sm text-fg-muted">La miniature est vue en petit, au milieu des autres vidéos : le titre doit se lire à cette taille.</p>
          <div class="grid w-[300px] grid-cols-3 gap-0.5" aria-label="Grille du profil">
            {#each [0, 1, 2, 3, 4, 5] as i (i)}
              <div class="relative aspect-[3/4] overflow-hidden bg-sunk">
                {#if i === 0 && mini}<img src={mini} alt="" class="size-full object-cover" />{/if}
                {#if i === 0}<span class="absolute bottom-1 left-1 rounded-sm bg-sunk/85 px-1 text-xs font-semibold text-fg">▷ 0</span>{/if}
              </div>
            {/each}
          </div>
          <label class="flex min-h-11 items-center gap-2.5 text-sm"
            ><input type="checkbox" class="size-5 accent-link" bind:checked={safe} /> Montrer les zones que l'application recouvre</label
          >
          {#if !mini}<p class="text-sm text-warning">Génère la miniature dans Produire pour la voir ici.</p>{/if}
          <button type="button" class="{btnQuiet} {btnSm} justify-self-start" onclick={() => (mode = 'film')}>Revenir au film</button>
        </div>
      </div>
    {/if}
  </div>
</dialog>
