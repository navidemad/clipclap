<script lang="ts">
import { tick } from 'svelte';
import { controleDialogues, controleVideos } from '@/lib/controles';
import { type Dialogues, differences } from '@/lib/dialogues.svelte';
import { production } from '@/lib/production.svelte';
import { qualitySummary, type Reviewed } from '@/lib/quality';
import { texteAlerte } from '@/lib/visual';
import type { VisualReview } from '@/lib/visual.svelte';
import GenerationDialog from './GenerationDialog.svelte';
import LigneControle from './LigneControle.svelte';
import { segment, segmentGroup } from './ui';
import Button from './ui/Button.svelte';
import Dialog from './ui/Dialog.svelte';

let {
  clips,
  onscene,
  dialogues,
  visual,
  onretry,
  lignes = false,
}: {
  /** Au montage : une ligne pour les dialogues, une pour les vidéos, dans « À vérifier ». */
  lignes?: boolean;
  onretry?: (n: number) => void;
  dialogues?: Dialogues;
  visual?: VisualReview;
  clips: Reviewed[];
  onscene: (n: number) => void;
} = $props();
const hint = $props.id();
let confirmation = $state<GenerationDialog>();
let selected = $state<number>();
async function retry(n: number) {
  selected = n;
  await tick();
  confirmation?.open();
}
let dialog = $state<HTMLDialogElement>();
let tab = $state('Scènes');
const spoken = $derived(clips.filter((c) => c.line && c.url));
const playable = $derived(spoken.filter((c) => !c.report?.noAudioTrack));
const pendingLines = $derived(playable.filter((c) => !c.dialogue));
const visualClips = $derived(clips.filter((c) => c.url));
const remaining = $derived(visualClips.filter((c) => !c.findings).length);
const joins = $derived(tab === 'Raccords');
const { pending, flagged } = $derived(qualitySummary(clips));
export function open(onglet?: string) {
  if (onglet) tab = onglet;
  else if (visual && !visualClips.length) tab = 'Visuel';
  dialog?.showModal();
}
function go(n: number) {
  dialog?.close();
  onscene(n);
}
</script>

{#snippet words(text:string,other?:string)}
  {#if other}
    {#each differences(text,other) as token,i (i)}
      {#if token.changed}<mark class="bg-transparent text-warning underline">{token.part}</mark>{:else}{token.part}{/if}
    {/each}
  {:else}{text}{/if}
{/snippet}
{#if lignes}
  {const paroles = $derived(controleDialogues(clips))}
  {#if paroles}
    <LigneControle controle={dialogues?.progress ? { ton: 'cours', texte: dialogues.progress } : paroles}>
      {#snippet action(description)}<Button size="sm" aria-describedby={description} aria-haspopup="dialog" onclick={() => open('Dialogues')}>{paroles.ton === 'ok' ? 'Revoir les dialogues' : 'Écouter les dialogues'}</Button>{/snippet}
    </LigneControle>
  {/if}
  <LigneControle controle={controleVideos(clips)}>
    {#snippet detail()}{#if visual?.error}<p class="text-warning">{visual.error}</p>
      {:else if visual?.enabled}<p role="status">{visual.current ? `Codex vérifie la scène ${visual.current}…` : 'Contrôle visuel automatique actif'}</p>{/if}{/snippet}
    {#snippet action(description)}<Button size="sm" aria-describedby={description} aria-haspopup="dialog" onclick={() => open()}>Contrôle qualité</Button>{/snippet}
  </LigneControle>
{:else}
<div class="flex flex-wrap items-center gap-3 text-sm">
  <Button size="sm" aria-describedby={hint} aria-haspopup="dialog" onclick={() => open()}>Contrôle qualité{flagged && !pending ? ` · ${flagged} vidéo${flagged > 1 ? 's' : ''} à vérifier` : ''}</Button>
  <div class="min-w-36 flex-1 text-xs text-fg-muted">
    <p id={hint}>Vérifie les vidéos, les raccords et les dialogues.</p>
    <p role="status">{#if !visualClips.length}{visual?.enabled?'En attente des vidéos.':'Tu peux activer le contrôle visuel avant de recevoir les vidéos.'}{:else if pending}Analyse en cours…{:else if pendingLines.length}Contrôle technique terminé · {pendingLines.length} dialogue{pendingLines.length>1?"s":""} à écouter{:else if !flagged}Aucune alerte technique{/if}</p>
    {#if visual?.error}<p class="text-warning">{visual.error}</p>
    {:else if visual?.enabled}<p role="status">{visual.current ? `Codex vérifie la scène ${visual.current}…` : 'Contrôle visuel automatique actif'}</p>{/if}
  </div>
</div>
{/if}

<Dialog heading="Contrôle qualité" width="wide" bind:element={dialog} onclose={()=>{dialogues?.stop();tab='Scènes'}} aria-labelledby="qualityTitle">
  <div class="grid gap-4 text-sm">
    <div class="{segmentGroup} justify-self-start" role="group" aria-label="Contrôle à afficher">
      {#each (visual?['Scènes','Visuel','Raccords','Dialogues']:['Scènes','Raccords','Dialogues']) as name (name)}
        <button type="button" class={segment} aria-pressed={tab===name} onclick={()=>{if(tab!==name) dialogues?.stop();tab=name}}>{name}</button>
      {/each}
    </div>
    {#if tab==='Visuel' && visual}
      <p class="text-fg-muted">Pour chaque vidéo déjà reçue ou à venir, ClipClap envoie à Codex 16 vues, un extrait du scénario et les images de raccord disponibles. Une demande sur ton quota par prise. « Regarder de plus près » en ajoute une, avec 16 vues serrées autour de l’alerte. Aucun son envoyé. Fermer cette fenêtre laisse le contrôle actif jusqu’à la sortie de la production.</p>
      <div class="flex items-center gap-3">
        {#if visual.enabled}
          <Button size="sm" onclick={()=>visual.stop()}>Arrêter le contrôle automatique</Button>
        {:else}
          <Button size="sm" onclick={()=>visual.start()}>Activer le contrôle automatique</Button>
        {/if}
        <p role="status" class="text-fg-muted">{#if visual.error}<span class="text-warning">{visual.error}</span>{:else if visual.current}Scène {visual.current} · Analyse en cours…{:else}Vidéos vérifiées · {visualClips.length-remaining} sur {visualClips.length} · {visual.enabled?'En attente des prochaines prises':'Contrôle désactivé'}{/if}</p>
      </div>
    {:else if tab==='Dialogues'}
      <p class="text-fg-muted">Compare les mots entendus aux répliques prévues. Valider confirme seulement cette prise. Le texte et les temps restent intacts.</p>
      {#if dialogues && playable.length}
        <div class="flex items-center gap-3">
          {#if dialogues.progress}
            <Button size="sm" onclick={()=>dialogues?.stop()}>Arrêter l’écoute</Button>
          {:else if pendingLines.length}
            <Button size="sm" onclick={()=>dialogues?.check(pendingLines)}>Vérifier les dialogues restants ({pendingLines.length})</Button>
          {/if}
          <span role="status" class="text-fg-muted">{dialogues.progress || (pendingLines.length?'':'Écoute terminée. Vérifie les résultats ci-dessous.')}</span>
        </div>
      {/if}
    {:else if joins}
      <p class="text-fg-muted">Compare la fin de chaque scène au début de la suivante. Vérifie les personnages, les objets et le décor.</p>
    {:else}
      <p class="text-fg-muted">ClipClap vérifie la durée, l’image et le son des scènes avec dialogue. Un plan fixe, un changement de plan ou un silence peut être volontaire.</p>
    {/if}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <section class="grid max-h-[60vh] gap-3 overflow-y-auto pr-2 [overflow-wrap:anywhere]" tabindex="0" aria-label={tab==='Scènes'?'Résultats par scène':tab}>
      {#if tab==='Visuel'}
        {#each visualClips as clip (clip.n)}
          <article class="flex items-center gap-3 rounded-card bg-sunk p-3">
            <video class="max-h-56 w-40 shrink-0 rounded-md" src={clip.url} controls muted playsinline preload="metadata" aria-label="Vérifier la vidéo de la scène {clip.n}"></video>
            <div class="grid grow gap-2">
              <h3 class="font-semibold">Scène {clip.n} · {clip.title}</h3>
              {#if clip.findings}
                {#each clip.findings as alerte (texteAlerte(alerte))}
                  {#if alerte.avis === 'ecartee'}
                    <p class="text-fg-muted">Non confirmé de plus près · {texteAlerte(alerte)}</p>
                  {:else}
                    <p class="text-warning">{alerte.avis ? 'Confirmé de plus près · ' : ''}{texteAlerte(alerte)}</p>
                    {#if !alerte.avis && visual?.current == null}
                      <Button class="justify-self-start" size="sm" onclick={()=>visual?.preciser(clip.n,alerte)}>Regarder de plus près</Button>
                    {/if}
                  {/if}
                {:else}<p>Aucun écart repéré sur les 16 vues.</p>{/each}
                {#if visual?.current===clip.n}<p class="text-fg-muted">Relecture en cours…</p>{/if}
              {:else}<p class="text-fg-muted">{visual?.current===clip.n?'Analyse en cours…':'Vidéo à vérifier'}</p>{/if}
              <Button class="justify-self-start" size="sm" onclick={()=>go(clip.n)}>Voir la scène {clip.n}</Button>
            </div>
          </article>
        {/each}
      {:else if tab==='Dialogues'}
        {#each spoken as clip (clip.n)}
          <article class="grid gap-3 rounded-card bg-sunk p-4">
            <div class="flex items-center justify-between gap-3">
              <h3 class="font-semibold">Scène {clip.n} · {clip.title}</h3>
              <Button size="sm" class="shrink-0" onclick={()=>go(clip.n)}>Voir la scène {clip.n}</Button>
            </div>
            <p><strong>Prévu</strong> · {@render words(clip.line||'',clip.dialogue?.heard)}</p>
            {#if clip.report?.noAudioTrack}
              <p class="text-warning">Cette vidéo n’a pas de piste sonore. Remplace-la pour vérifier les répliques.</p>
            {:else if clip.dialogue}
              {#if clip.dialogue.heard}<p><strong>Entendu</strong> · {@render words(clip.dialogue.heard,clip.line)}</p>
              {#if clip.dialogue.warning && production.pkg?.chars.length}<p class="text-xs text-fg-muted">Noms à comparer à l’écoute · {production.pkg.chars.map(c=>c.name).join(', ')}</p>{/if}{/if}
              {#if clip.dialogue.warning}<p class="text-warning">{clip.dialogue.warning}</p>
              {:else if clip.dialogue.accepted}<p class="text-success">Dialogue validé à l’écoute.</p>
              {:else}<p class="text-success">Les mots correspondent.</p>{/if}
            {:else}<p class="text-fg-muted">Dialogue à écouter</p>{/if}
            {#if dialogues && !clip.report?.noAudioTrack}
              <div class="flex flex-wrap items-center gap-3">
                <audio class="h-10 grow" aria-label="Écouter la scène {clip.n}" controls preload="none" src={clip.url}></audio>
                  {#if clip.dialogue?.warning && clip.dialogue.heard && clip.url}
                    <Button size="sm" onclick={()=>clip.url && dialogues?.accept(clip.url)}>J’ai écouté, la voix est bonne</Button>
                  {/if}
                {#if !dialogues.progress}
                  <Button size="sm" onclick={()=>dialogues?.check([clip])}>{clip.dialogue?'Revérifier':'Vérifier'} la scène {clip.n}</Button>
                {/if}
              </div>
            {/if}
          </article>
        {:else}
          <p>Ajoute une vidéo avec des répliques pour comparer les dialogues.</p>
        {/each}
      {:else if joins}
        {#each clips.slice(1) as next,i (next.n)}
          <article class="grid grid-cols-2 gap-3 rounded-card bg-sunk p-3">
            {#each [clips[i],next] as clip,j (clip.n)}
              {const src=$derived(j?clip.report?.first:clip.report?.last)}
              <button type="button" class="grid justify-items-center gap-2 rounded-md p-1 hover:bg-raised" onclick={()=>go(clip.n)}>
                <span class="font-semibold">{j?'Début':'Fin'} · Scène {clip.n}</span>
                {#if src}
                  <img class="h-60 rounded-md" {src} alt="" />
                {:else}
                  <span class="self-center text-fg-muted">{!clip.url?'Vidéo manquante':clip.report?'Image indisponible':'Analyse en cours…'}</span>
                {/if}
                <span class="text-xs text-link">Voir la scène</span>
              </button>
            {/each}
          </article>
        {:else}
          <p>Il faut deux scènes pour comparer un raccord.</p>
        {/each}
      {:else}
        {#each clips as clip (clip.n)}
          <article class="flex items-center gap-4 rounded-card bg-sunk p-4">
            {#if clip.report?.first}<img class="h-24 rounded-md" src={clip.report.first} alt="" />{/if}
            <div class="grid grow gap-1">
              <h3 class="font-semibold">Scène {clip.n} · {clip.title}</h3>
              {#if !clip.url}<p class="text-fg-muted">Vidéo manquante</p>
              {:else if !clip.report}<p role="status" class="text-fg-muted">Analyse en cours…</p>
              {:else}
                {#each clip.report.warnings as warning (warning)}
                  <p class="text-warning">{warning}</p>
                {:else}<p class="text-success">Aucune alerte</p>{/each}
              {/if}
            </div>
            <div class="grid shrink-0 gap-2">
              <Button size="sm" onclick={()=>go(clip.n)}>Voir la scène {clip.n}</Button>
              {#if clip.report?.warnings.length && onretry}
                <Button size="sm" aria-haspopup="dialog" aria-label="Refaire la vidéo de la scène {clip.n}" onclick={()=>retry(clip.n)}>Refaire la vidéo</Button>
              {/if}
            </div>
          </article>
        {/each}
      {/if}
    </section>
  </div>
</Dialog>

{#if selected !== undefined && onretry}
  <GenerationDialog bind:this={confirmation} label="Vidéo, scène {selected}" video ready pending={false}
    onconfirm={()=>{if(selected !== undefined && onretry){dialog?.close();onretry(selected)}}}/>
{/if}
