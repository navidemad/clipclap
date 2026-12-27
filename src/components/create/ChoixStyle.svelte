<script lang="ts">
import Sparkles from '@lucide/svelte/icons/sparkles';
import { type Camera, cameras, exemplesCamera } from '@/lib/camera';
import { ambiances, type Regie } from '@/lib/regie';
import { sectionHead } from '../ui';
import Vignette from './Vignette.svelte';

// La lumière et la caméra du film, chacune sur une rangée d’exemples. Rien n’est généré : les portraits viennent du catalogue.
let {
  regie,
  writer,
  busy,
  onchoisir,
}: { regie?: Regie; writer: string; busy?: string; onchoisir: (choix: { ambiance?: string; camera?: Camera }) => void } = $props();
</script>

<section class="grid gap-bloc" aria-labelledby="tAmbiance">
  <div class={sectionHead}><h3 id="tAmbiance" class="text-lg font-semibold">Ambiance</h3><p class="text-sm text-fg-muted">La lumière et les couleurs de toutes les scènes. Tes personnages gardent les leurs.</p></div>
  <div class="grid grid-cols-6 gap-bloc" role="group" aria-label="Ambiance">
    <Vignette titre="Automatique" detail="{writer} choisit la lumière selon ton histoire." choisi={!regie?.ambiance} {busy} onclick={() => onchoisir({ ambiance: undefined, camera: regie?.camera })}>
      {#snippet visuel()}
        <span class="relative flex h-60 overflow-hidden bg-sunk" aria-hidden="true">
          {#each ambiances as a (a.nom)}<img src={a.image} alt="" class="h-full w-1/5 object-cover object-[50%_20%] opacity-60" />{/each}
          <Sparkles size={32} class="absolute inset-0 m-auto text-fg" />
        </span>
      {/snippet}
    </Vignette>
    {#each ambiances as a (a.nom)}
      <Vignette titre={a.nom} detail={a.rendu} choisi={regie?.ambiance === a.nom} {busy} onclick={() => onchoisir({ ambiance: a.nom, camera: regie?.camera })}>
        {#snippet visuel()}
          <img src={a.image} alt="" class="h-55 w-full object-cover object-[50%_20%]" />
          <span class="flex h-5" aria-hidden="true">{#each a.palette as couleur (couleur)}<span class="grow" style:background={couleur}></span>{/each}</span>
        {/snippet}
      </Vignette>
    {/each}
  </div>
</section>

<section class="grid gap-bloc" aria-labelledby="tCamera">
  <div class={sectionHead}><h3 id="tCamera" class="text-lg font-semibold">Caméra</h3><p class="text-sm text-fg-muted">Le même plan, au début, au milieu et à la fin.</p></div>
  <div class="grid grid-cols-4 gap-bloc" role="group" aria-label="Caméra">
    {#snippet plans(cadres: readonly string[])}
      <span class="flex h-40 gap-1 bg-sunk" aria-hidden="true">
        {#each cadres as cadre, i (i)}
          <span class="min-w-0 flex-1 overflow-hidden"><img src="/personnages/drama-classique.jpg" alt="" class="size-full object-cover object-[50%_20%]" style:transform={cadre} /></span>
        {/each}
      </span>
    {/snippet}
    <Vignette titre="Automatique" detail="{writer} adapte le cadre au rythme de chaque scène." choisi={!regie?.camera} {busy} onclick={() => onchoisir({ ambiance: regie?.ambiance, camera: undefined })}>
      {#snippet visuel()}{@render plans([exemplesCamera.Stable.cadres[0], exemplesCamera['Cinéma'].cadres[1], exemplesCamera.Dynamique.cadres[2]])}{/snippet}
    </Vignette>
    {#each cameras as camera (camera)}
      <Vignette titre={camera} detail={exemplesCamera[camera].effet} choisi={regie?.camera === camera} {busy} onclick={() => onchoisir({ ambiance: regie?.ambiance, camera })}>
        {#snippet visuel()}{@render plans(exemplesCamera[camera].cadres)}{/snippet}
      </Vignette>
    {/each}
  </div>
</section>
