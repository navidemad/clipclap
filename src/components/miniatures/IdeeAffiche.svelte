<script lang="ts">
import type { AtelierFilm } from '@/lib/atelier.svelte';
import { basculerPhrase, COULEURS_AFFICHE, MISES_EN_SCENE } from '@/lib/thumbnail';
import { field, hint, label } from '../ui';
import MiseEnScene from './MiseEnScene.svelte';

// L’idée d’affiche : un croquis et une couleur écrivent une phrase dans le champ, que le créateur garde, corrige ou efface.
let { atelier, choix = false }: { atelier: AtelierFilm; choix?: boolean } = $props();
function basculer(phrase: string, famille: readonly { phrase: string }[]) {
  atelier.idee = basculerPhrase(atelier.idee, phrase, famille);
  atelier.changer();
}
</script>

<section class="grid gap-bloc">
  <div class="grid grid-cols-3 gap-controle" role="group" aria-label="Mise en scène">
    {#each MISES_EN_SCENE as m (m.cle)}
      <button type="button" aria-pressed={atelier.idee.includes(m.phrase)} onclick={() => basculer(m.phrase, MISES_EN_SCENE)}
        class="grid gap-1 rounded-control border border-border-strong bg-input p-1 text-center text-xs font-medium hover:border-accent aria-pressed:border-link aria-pressed:bg-accent-soft"><MiseEnScene cle={m.cle} />{m.nom}</button>
    {/each}
  </div>
  <div class="grid gap-1">
    <span class="text-xs font-semibold">Couleur de la série</span>
    <div class="flex flex-wrap gap-controle" role="group" aria-label="Couleur de la série">
      {#each COULEURS_AFFICHE as c (c.nom)}
        {const active = $derived(atelier.idee.includes(c.phrase))}
        <button type="button" aria-label={c.nom} title={c.nom} aria-pressed={active} onclick={() => basculer(c.phrase, COULEURS_AFFICHE)} style:background={c.teinte}
          class="grid size-8 place-items-center rounded-full font-bold text-on-accent {active ? 'ring-2 ring-fg ring-offset-2 ring-offset-card' : ''}">{active ? '✓' : ''}</button>
      {/each}
    </div>
  </div>
  <label class={label}>{choix ? 'Idée d’affiche de la proposition 1' : 'Idée d’affiche'}
    <textarea class="{field} text-sm font-normal" rows="4" placeholder="Le patron, géant, se penche sur l’atelier comme un orage. Lettres en tôle rouillée boulonnée, étincelles orange." bind:value={atelier.idee}></textarea>
  </label>
  <p class={hint}>L’affiche n’a pas à montrer un plan du film. Laisse vide et ChatGPT invente.{choix ? ' Les autres propositions gardent leur idée.' : ''}</p>
</section>
