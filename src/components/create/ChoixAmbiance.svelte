<script lang="ts">
import Sparkles from '@lucide/svelte/icons/sparkles';
import { ambiances } from '@/lib/regie';
import Vignette from './Vignette.svelte';

// La lumière du film, montrée par des portraits du catalogue déjà éclairés ainsi. Rien n’est généré.
let { value, writer, busy, onchoisir }: { value?: string; writer: string; busy?: string; onchoisir: (ambiance?: string) => void } =
  $props();
</script>

<div class="grid grid-cols-6 gap-bloc" role="group" aria-label="Ambiance">
  <Vignette titre="Automatique" detail="{writer} accorde la lumière à ton histoire." choisi={!value} conseil="Chaque scène garde la lumière qui lui va." {busy} onclick={() => onchoisir(undefined)}>
    {#snippet visuel()}
      <span class="relative flex h-80 overflow-hidden bg-sunk" aria-hidden="true">
        {#each ambiances as a (a.nom)}<img src={a.image} alt="" class="h-full w-1/5 object-cover object-[50%_20%] opacity-60" />{/each}
        <Sparkles size={32} class="absolute inset-0 m-auto text-fg" />
      </span>
    {/snippet}
  </Vignette>
  {#each ambiances as a (a.nom)}
    <Vignette titre={a.nom} detail={a.rendu} choisi={value === a.nom} {busy} onclick={() => onchoisir(a.nom)}>
      {#snippet visuel()}
        <img src={a.image} alt="" class="h-75 w-full object-cover object-[50%_20%]" />
        <span class="flex h-5" aria-hidden="true">{#each a.palette as couleur (couleur)}<span class="grow" style:background={couleur}></span>{/each}</span>
      {/snippet}
    </Vignette>
  {/each}
</div>
