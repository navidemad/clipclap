<script lang="ts">
import { type Camera, cameras, exemplesCamera } from '@/lib/camera';
import Vignette from './Vignette.svelte';

// Le mouvement de caméra du film, montré par trois instants du même plan.
let { value, writer, busy, onchoisir }: { value?: Camera; writer: string; busy?: string; onchoisir: (camera?: Camera) => void } = $props();
</script>

{#snippet plans(cadres: readonly string[])}
  <span class="flex h-75 gap-1 bg-sunk" aria-hidden="true">
    {#each cadres as cadre, i (i)}
      <span class="min-w-0 flex-1 overflow-hidden"><img src="/personnages/drama-classique.jpg" alt="" class="size-full object-cover object-[50%_20%]" style:transform={cadre} /></span>
    {/each}
  </span>
{/snippet}

<div class="grid grid-cols-4 gap-bloc" role="group" aria-label="Caméra">
  <Vignette titre="Automatique" detail="{writer} adapte le cadre au rythme de chaque scène." choisi={!value} conseil="Une dispute et un aveu ne se filment pas pareil." {busy} onclick={() => onchoisir(undefined)}>
    {#snippet visuel()}{@render plans([exemplesCamera.Stable.cadres[0], exemplesCamera['Cinéma'].cadres[1], exemplesCamera.Dynamique.cadres[2]])}{/snippet}
  </Vignette>
  {#each cameras as camera (camera)}
    <Vignette titre={camera} detail={exemplesCamera[camera].effet} choisi={value === camera} {busy} onclick={() => onchoisir(camera)}>
      {#snippet visuel()}{@render plans(exemplesCamera[camera].cadres)}{/snippet}
    </Vignette>
  {/each}
</div>
