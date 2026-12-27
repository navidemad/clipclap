<script lang="ts">
import { PLANCHES_MAX } from '@/lib/thumbnail';
import { field, hint, label } from './ui';

// Ce que ChatGPT doit dessiner. `suite` : l’affiche de la série est reprise, seule une variation se décrit.
let {
  sheets,
  suite,
  choix,
  moment = $bindable(),
  idee = $bindable(),
  refs = $bindable(),
}: { sheets: { out: string; name?: string }[]; suite: boolean; choix: boolean; moment: string; idee: string; refs: string[] } = $props();
</script>

<label class={label}>{suite ? 'Ce qui change sur l’affiche' : 'Moment à illustrer'}
  <textarea class="{field} text-sm font-normal" rows="3" placeholder={suite ? 'Un détail : une expression, un objet, une lumière. Laisse vide pour changer seulement le numéro.' : 'Décris l’action, l’émotion et l’objet qui intrigue.'} bind:value={moment}></textarea>
</label>
{#if !suite}
<label class={label}>{choix ? 'Idée d’affiche de la proposition 1' : 'Idée d’affiche'}
  <textarea class="{field} text-sm font-normal" rows="4" placeholder="Le patron, géant, se penche sur l’atelier comme un orage. Turquoise partout. Lettres en tôle rouillée boulonnée, étincelles orange." bind:value={idee}></textarea>
</label>
<p class={hint}>Lâche-toi, et décris aussi la couleur de la série et les lettres du titre. L’affiche n’a pas à montrer un plan du film. Laisse vide et ChatGPT invente.{choix ? ' Les autres propositions gardent leur idée.' : ''}</p>
{/if}
{#if sheets.length}
  <fieldset class="grid gap-1">
    <legend class="text-xs font-semibold">Personnages à montrer</legend>
    <div class="flex flex-wrap gap-x-4">
      {#each sheets as sheet (sheet.out)}
        <label class="flex min-h-8 items-center gap-2 text-sm">
          <input type="checkbox" class="size-5 accent-link" bind:group={refs} value={sheet.out} disabled={refs.length>=PLANCHES_MAX&&!refs.includes(sheet.out)} />
          {sheet.name}
        </label>
      {/each}
    </div>
    <p class={hint}>ClipClap joint jusqu’à {PLANCHES_MAX} planches à la demande.</p>
  </fieldset>
{/if}
