<script lang="ts">
import { checkTrack, defaultMix, fontChoices, type Mix, marginVChoices, outlineChoices } from '@/lib/mix';
import { subtitleCues } from '@/lib/parse';
import { production } from '@/lib/production.svelte';
import DirectionMusicale from './DirectionMusicale.svelte';
import MusicLibrary from './MusicLibrary.svelte';
import PhonePreview from './PhonePreview.svelte';
import { dialogActions, fieldInline, hint } from './ui';
import Button from './ui/Button.svelte';
import Dialog from './ui/Dialog.svelte';
import FileButton from './ui/FileButton.svelte';

let { demo = false }: { demo?: boolean } = $props();
const cues = $derived(subtitleCues(production.timeline));
let example = $state(-1);
const line = $derived.by(() => {
  const longest = cues[example] ?? cues.reduce((a, b) => (a.text.length >= b.text.length ? a : b), cues[0]);
  if (longest) return { subtitle: longest.text, image: production.urls['scene:' + production.timeline[longest.scene].n] };
  return { subtitle: 'Exemple de sous-titres', image: production.urls['scene:1'] };
});
let library = $state<MusicLibrary>();
let dialog = $state<HTMLDialogElement>();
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
  example = -1;
  draft = { ...production.mix };
  error = '';
  dialog?.showModal();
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
    if (demo || (await production.setMix(draft, track))) dialog?.close();
    else error = 'Réglages non enregistrés. Vérifie la musique et l’espace disponible.';
  } finally {
    busy = false;
  }
}
</script>
<Button size="sm" aria-haspopup="dialog" disabled={production.running} title={production.running?'Attends la fin de la production.':undefined} onclick={open}>Musique et sous-titres</Button>
<Dialog heading="Musique et sous-titres" locked={wait} width="wide" bind:element={dialog} aria-label="Musique et sous-titres"
  onclose={()=>{track=undefined;preview=''}} oncancel={e=>{if(busy)e.preventDefault()}}>
  <form class="grid grid-cols-[auto_1fr] items-center gap-6" onsubmit={e=>{e.preventDefault();save()}}>
    <PhonePreview width={250} mix={draft} subtitle={line.subtitle}>
      {#if line.image}<img src={line.image} alt="Décor de la scène"/>
      {:else}<div class="size-full bg-linear-to-b from-link to-sunk"></div>{/if}
    </PhonePreview>
    <div class="grid min-w-0 gap-4 text-sm">
      <fieldset disabled={busy} class="grid min-w-0 gap-2">
        <legend class="mb-1 font-semibold">Musique de fond</legend>
        <Button class="justify-self-start" size="sm" aria-haspopup="dialog" onclick={()=>library?.ouvrir()}>Explorer les musiques TikTok</Button>
        <DirectionMusicale choisir={choose}/>
        <FileButton size="sm" class="justify-self-start" accept=".mp3,.wav" disabled={busy} title={wait} onpick={choose}>
          {draft.music?'Changer la musique':'Choisir une musique'} · MP3 ou WAV
        </FileButton>
        {#if draft.music}<p class="{hint} truncate">{track instanceof File?track.name:production.state.musicTitle??'Musique du film'}</p>{/if}
        {#if draft.music}
          <div class="flex items-center gap-2">
            {#if track && preview}<audio bind:this={player} src={preview} controls class="h-10 min-w-0 flex-1"></audio>{/if}
            <Button variant="ghost" size="sm" onclick={()=>{track=undefined;draft.music=undefined;error=''}}>Retirer la musique</Button>
          </div>
          <label class="flex gap-3">Volume <input type="range" min="0" max="100" class="grow accent-link" bind:value={draft.volume}/>{draft.volume} %</label>
          <label><input type="checkbox" class="accent-link" bind:checked={draft.duck}/> Baisser la musique pendant les dialogues</label>
          <label><input type="checkbox" class="accent-link" bind:checked={draft.fade}/> Fondus au début et à la fin</label>
          <p class={hint}>Le morceau tourne en boucle. Écoute le mélange dans l’aperçu TikTok. Le Studio ajuste le volume final selon le son des scènes.</p>
        {/if}
      </fieldset>
      <fieldset disabled={busy} class="grid grid-cols-2 gap-3">
        <legend class="mb-2 font-semibold">Sous-titres incrustés</legend>
        <label class="grid gap-1">Taille<select class={fieldInline} bind:value={draft.font}>
          {#each fontChoices as [n,name] (n)}<option value={n}>{name}</option>{/each}
        </select></label>
        <label class="grid gap-1">Position<select class={fieldInline} bind:value={draft.marginV}>
          {#each marginVChoices as [n,name] (n)}<option value={n}>{name}</option>{/each}
        </select></label>
        <label class="grid gap-1">Contour<select class={fieldInline} bind:value={draft.outline}>
          {#each outlineChoices as [n,name] (n)}<option value={n}>{name}</option>{/each}
        </select></label>
        <label class="grid gap-1">Couleur<select class={fieldInline} bind:value={draft.yellow}>
          <option value={false}>Blanc</option><option value={true}>Jaune</option>
        </select></label>
      </fieldset>
      {#if cues.length>1}<label class="grid min-w-0 gap-1">Tester le cadrage<select class="{fieldInline} min-w-0 max-w-full" bind:value={example}>
        <option value={-1}>Réplique la plus longue</option>{#each cues as cue,i (i)}<option value={i}>Scène {cue.scene+1} · {cue.text.slice(0,55)}</option>{/each}</select></label>{/if}
      <p class={hint}>Le nombre de lignes dépend aussi de la largeur des mots. Le style s’applique au texte incrusté dans la vidéo. Sur une piste séparée, le lecteur choisit le style.</p>
      {#if error}<p role="alert" class="text-danger">{error}</p>{/if}
      <div class={dialogActions}>
        <Button disabled={busy} title={wait} onclick={()=>dialog?.close()}>Annuler</Button>
        <Button type="submit" variant="primary" disabled={busy} title={wait}>{busy?'Patiente…':'Enregistrer les réglages'}</Button>
      </div>
    </div>
  </form>
</Dialog>
<MusicLibrary bind:this={library} {demo}/>
