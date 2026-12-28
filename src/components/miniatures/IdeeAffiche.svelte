<script lang="ts">
import Check from '@lucide/svelte/icons/check';
import Pipette from '@lucide/svelte/icons/pipette';
import type { AtelierFilm } from '@/lib/atelier.svelte';
import { basculerPhrase, COULEURS_AFFICHE, cocheClaire, couleurDe, MISES_EN_SCENE, poserCouleur } from '@/lib/thumbnail';
import { field, hint, label } from '../ui';
import MiseEnScene from './MiseEnScene.svelte';

// L’idée d’affiche : un croquis et une couleur écrivent une phrase dans le champ, que le créateur garde, corrige ou efface.
let { atelier, choix = false }: { atelier: AtelierFilm; choix?: boolean } = $props();
function basculer(phrase: string) {
  atelier.idee = basculerPhrase(atelier.idee, phrase, MISES_EN_SCENE);
  atelier.changer();
}
const couleur = $derived(couleurDe(atelier.idee));
const libre = $derived(couleur && !COULEURS_AFFICHE.some((c) => c.teinte === couleur) ? couleur : undefined);
function colorer(teinte?: string) {
  atelier.idee = poserCouleur(atelier.idee, teinte);
  atelier.changer();
}
const pastille = 'grid size-8 place-items-center rounded-full';
const choisie = 'ring-2 ring-fg ring-offset-2 ring-offset-card';
</script>

{#snippet coche(teinte: string)}<Check size={18} strokeWidth={3} class={cocheClaire(teinte) ? 'text-fg' : 'text-on-accent'} aria-hidden="true" />{/snippet}

<section class="grid gap-bloc">
  <div class="grid grid-cols-3 gap-controle" role="group" aria-label="Mise en scène">
    {#each MISES_EN_SCENE as m (m.cle)}
      <button type="button" aria-pressed={atelier.idee.includes(m.phrase)} onclick={() => basculer(m.phrase)}
        class="grid gap-1 rounded-control border border-border-strong bg-input p-1 text-center text-xs font-medium hover:border-accent aria-pressed:border-link aria-pressed:bg-accent-soft"><MiseEnScene cle={m.cle} />{m.nom}</button>
    {/each}
  </div>
  <div class="grid gap-1">
    <span class="text-xs font-semibold">Couleur de la série</span>
    <div class="flex flex-wrap gap-controle" role="group" aria-label="Couleur de la série">
      {#each COULEURS_AFFICHE as c (c.nom)}
        {const active = $derived(couleur === c.teinte)}
        <button type="button" aria-label={c.nom} title={c.nom} aria-pressed={active} onclick={() => colorer(active ? undefined : c.teinte)} style:background={c.teinte} class="{pastille} {active ? choisie : ''}">{#if active}{@render coche(c.teinte)}{/if}</button>
      {/each}
      <!-- Le sélecteur du système couvre la pastille : un clic l’ouvre, la couleur choisie la remplit. -->
      <label title="Choisir une autre couleur" style:background={libre} class="{pastille} relative focus-within:ring-2 focus-within:ring-link {libre ? choisie : 'border border-border-field bg-input text-fg'}">
        {#if libre}{@render coche(libre)}{:else}<Pipette size={16} aria-hidden="true" />{/if}
        <input type="color" aria-label="Autre couleur" class="absolute inset-0 size-full cursor-pointer opacity-0" value={couleur ?? COULEURS_AFFICHE[0].teinte} oninput={(e) => colorer(e.currentTarget.value)} />
      </label>
    </div>
  </div>
  <label class={label}>{choix ? 'Idée d’affiche de la proposition 1' : 'Idée d’affiche'}
    <textarea class="{field} text-sm font-normal" rows="4" placeholder="Le patron, géant, se penche sur l’atelier comme un orage. Lettres en tôle rouillée boulonnée, étincelles orange." bind:value={atelier.idee}></textarea>
  </label>
  <p class={hint}>L’affiche n’a pas à montrer un plan du film. Laisse vide et ChatGPT invente.{choix ? ' Les autres propositions gardent leur idée, la couleur vaut pour toutes.' : ''}</p>
</section>
