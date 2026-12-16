<script lang="ts">
import { checkTrack, defaultMix, type Mix } from '@/lib/mix';
import { production } from '@/lib/production.svelte';
import PhonePreview from './PhonePreview.svelte';
import { btn, btnPri, btnQuiet, btnSm, fieldInline, hint } from './ui';

let { demo = false }: { demo?: boolean } = $props();
let dialog: HTMLDialogElement;
let draft = $state<Mix>({ ...defaultMix });
let busy = $state(false);
let track = $state<Blob>();
let error = $state('');
let preview = $state('');
let player = $state<HTMLAudioElement>();
const wait = $derived(busy ? 'Attends la fin de l’enregistrement ou de la lecture du fichier.' : undefined);
$effect(() => {
  if (!track) return;
  const url = URL.createObjectURL(track);
  preview = url;
  return () => URL.revokeObjectURL(url);
});
$effect(() => {
  if (player) player.volume = draft.volume / 100;
});
async function open() {
  draft = { ...production.mix };
  error = '';
  dialog.showModal();
  if (draft.music) {
    busy = true;
    try {
      track = await production.track();
    } catch {
      error = 'Musique introuvable. Choisis un fichier ou retire la musique.';
    } finally {
      busy = false;
    }
  }
}
async function choose(file?: File) {
  if (!file) return;
  busy = true;
  error = '';
  try {
    draft.music = await checkTrack(file);
    track = file;
  } catch {
    error = 'Musique illisible. Choisis un fichier MP3 ou WAV.';
  } finally {
    busy = false;
  }
}
async function save() {
  if (busy) return;
  busy = true;
  try {
    if (demo || (await production.setMix(draft, track))) dialog.close();
    else error = 'Réglages non enregistrés. Vérifie la musique et l’espace disponible.';
  } finally {
    busy = false;
  }
}
</script>
<button class="{btn} {btnSm}" aria-haspopup="dialog" disabled={production.running} title={production.running?'Attends la fin de la production.':undefined} onclick={open}>Musique et sous-titres</button>
<dialog bind:this={dialog} aria-label="Musique et sous-titres" class="m-auto w-full max-w-[800px] rounded-card bg-raised p-6 text-fg backdrop:bg-black/60"
  onclose={()=>{track=undefined;preview=''}} oncancel={e=>{if(busy)e.preventDefault()}}>
  <form class="grid grid-cols-[auto_1fr] items-center gap-6" onsubmit={e=>{e.preventDefault();save()}}>
    <PhonePreview width={250} mix={draft} subtitle="Tu croyais que j’allais abandonner ?">
      {#if production.urls['scene:1']}<img src={production.urls['scene:1']} alt="Première scène"/>
      {:else}<div class="size-full bg-linear-to-b from-link to-sunk"></div>{/if}
    </PhonePreview>
    <div class="grid min-w-0 gap-4 text-sm">
      <h2 class="font-display text-lg font-bold">Musique et sous-titres</h2>
      <fieldset disabled={busy} class="grid min-w-0 gap-2">
        <legend class="mb-1 font-semibold">Musique de fond</legend>
        <label class="{btn} {btnSm} cursor-pointer focus-within:ring-2 focus-within:ring-link">
          {draft.music?'Changer la musique':'Choisir une musique'} · MP3 ou WAV
          <input class="sr-only" type="file" accept=".mp3,.wav" onchange={e=>{choose(e.currentTarget.files?.[0]);e.currentTarget.value=''}}/>
        </label>
        {#if track instanceof File}<p class="{hint} truncate">{track.name}</p>{/if}
        {#if draft.music}
          <div class="flex items-center gap-2">
            {#if track && preview}<audio bind:this={player} src={preview} controls class="h-10 min-w-0 flex-1"></audio>{/if}
            <button type="button" class="{btnQuiet} {btnSm}" onclick={()=>{track=undefined;draft.music=undefined;error=''}}>Retirer la musique</button>
          </div>
          <label class="flex gap-3">Volume <input type="range" min="0" max="100" class="grow accent-link" bind:value={draft.volume}/>{draft.volume} %</label>
          <label><input type="checkbox" class="accent-link" bind:checked={draft.duck}/> Baisser la musique pendant les dialogues</label>
          <label><input type="checkbox" class="accent-link" bind:checked={draft.fade}/> Fondus au début et à la fin</label>
          <p class={hint}>Le morceau tourne en boucle. Écoute le mélange dans l’aperçu TikTok. FFmpeg ajuste le volume final selon le son des scènes.</p>
        {/if}
      </fieldset>
      <fieldset disabled={busy} class="grid grid-cols-2 gap-3">
        <legend class="mb-2 font-semibold">Sous-titres incrustés</legend>
        <label class="grid gap-1">Taille<select class={fieldInline} bind:value={draft.font}>
          {#each [9,10,11,12,13,14] as n (n)}<option value={n}>{n}</option>{/each}
        </select></label>
        <label class="grid gap-1">Position<select class={fieldInline} bind:value={draft.marginV}>
          {#each [[60,'Bas'],[70,'Standard'],[85,'Relevés'],[100,'Plus haut'],[120,'Centre']] as const as [n,name] (n)}<option value={n}>{name}</option>{/each}
        </select></label>
        <label class="grid gap-1">Contour<select class={fieldInline} bind:value={draft.outline}>
          {#each [0.5,1,1.5,2] as n (n)}<option value={n}>{n.toLocaleString('fr')}</option>{/each}
        </select></label>
        <label class="grid gap-1">Couleur<select class={fieldInline} bind:value={draft.yellow}>
          <option value={false}>Blanc</option><option value={true}>Jaune</option>
        </select></label>
      </fieldset>
      <p class={hint}>Le style s’applique si FFmpeg peut incruster le texte avec libass. Une piste séparée garde le style du lecteur.</p>
      {#if error}<p role="alert" class="text-danger">{error}</p>{/if}
      <div class="flex justify-end gap-3">
        <button type="button" class={btnQuiet} disabled={busy} title={wait} onclick={()=>dialog.close()}>Annuler</button>
        <button type="submit" class={btnPri} disabled={busy} title={wait}>{busy?'Patiente…':'Enregistrer les réglages'}</button>
      </div>
    </div>
  </form>
</dialog>
