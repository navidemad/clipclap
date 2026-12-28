<script lang="ts">
import Scissors from '@lucide/svelte/icons/scissors';
import { type ChargeScene, demandeAlleger, direCharge } from '@/lib/chargeScenes';
import { draft } from '@/lib/draft.svelte';
import Button from '../ui/Button.svelte';
import Notice from '../ui/Notice.svelte';

// Compté sur place dans la proposition, sans IA : une scène trop bavarde coupe la voix ou le geste une fois la vidéo payée.
let {
  scenes = draft.tropPleines,
  auteur,
  disabled,
  onalleger,
}: { scenes?: ChargeScene[]; auteur: string; disabled: boolean; onalleger: (demande: string) => void } = $props();
const une = $derived(scenes.length === 1);
// La demande d’allègement part avec les retouches cochées de la relecture : pas de second bouton.
const avecRetouches = $derived(!!draft.retenues().length);
</script>

{#if scenes.length}
  <div id="tropPleines" class="scroll-mt-6">
    <Notice tone="warning" title={une ? `Scène ${scenes[0].scene} trop pleine` : `${scenes.length} scènes trop pleines`}>
      {#each scenes as scene (scene.scene)}<p>{direCharge(scene)}</p>{/each}
      <p>Il manque du temps pour les gestes : la voix risque d’être coupée dans la vidéo.</p>
      {#if avecRetouches}<p>Appliquer les retouches allégera aussi {une ? 'cette scène' : 'ces scènes'}.</p>{/if}
      {#snippet aside()}
        {#if !avecRetouches}<Button size="sm" {disabled} onclick={() => onalleger(demandeAlleger(scenes))}><Scissors size={14} aria-hidden="true" />{une ? 'Faire alléger la scène' : 'Faire alléger ces scènes'} par {auteur}</Button>{/if}
      {/snippet}
    </Notice>
  </div>
{/if}
