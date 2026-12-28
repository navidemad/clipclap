<script lang="ts">
import Square from '@lucide/svelte/icons/square';
import { draft } from '@/lib/draft.svelte';
import { demandeRetouches } from '@/lib/relectureHistoire';
import Button from '../ui/Button.svelte';
import Notice from '../ui/Notice.svelte';
import RelectureHistoire from './RelectureHistoire.svelte';

// La relecture part seule : elle se place en dernier sous la proposition, pour que son avis ne fasse rien descendre sous la souris.
// L’en-tête l’annonce et y mène.
let { auteur, disabled, ondemander }: { auteur: string; disabled: boolean; ondemander: (texte: string) => void } = $props();
</script>

<div id="relectureHistoire" class="scroll-mt-5 border-t border-border-subtle py-3 empty:hidden">
  {#if draft.relectureSeule}
    <Notice tone="info" title="{auteur} relit ton histoire">
      <p>Tu peux déjà la lire, la modifier ou la valider. La demande compte dans ton abonnement {auteur}.</p>
      {#snippet aside()}<Button size="sm" onclick={() => draft.oublierRelecture()}><Square size={14} aria-hidden="true" />Arrêter</Button>{/snippet}
    </Notice>
  {:else if draft.relecture}
    {#key draft.relecture}<RelectureHistoire relecture={draft.relecture} {auteur} {disabled} onappliquer={(r) => ondemander(demandeRetouches(r, draft.tropPleines))} />{/key}
  {/if}
</div>
