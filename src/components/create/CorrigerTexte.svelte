<script lang="ts">
import { onMount, untrack } from 'svelte';
import { field, hint, label } from '../ui';

// Le texte de la proposition, à corriger soi-même. Quitter le champ l’enregistre : valider juste après envoie bien cette version.
let {
  texte,
  focus = true,
  oncorriger,
}: {
  texte: string;
  /** Faux dans le Kit : la page ne doit pas y descendre seule. */
  focus?: boolean;
  oncorriger: (texte: string) => void;
} = $props();
let valeur = $state(untrack(() => texte));
let champ: HTMLTextAreaElement;
onMount(() => {
  if (!focus) return;
  champ.focus({ preventScroll: true });
  champ.setSelectionRange(0, 0);
  champ.scrollIntoView({ block: 'center' });
});
</script>

<div class="grid gap-2">
  <label class={label} for="corriger">Ton histoire</label>
  <textarea id="corriger" bind:this={champ} class="{field} max-h-[60vh] min-h-60 resize-y field-sizing-content text-sm font-normal" aria-describedby="corrigerAide"
    bind:value={valeur} onchange={() => { if (valeur.trim()) oncorriger(valeur); else valeur = texte; }}></textarea>
  <p id="corrigerAide" class={hint}>Change les mots, garde les signes # et ** : ils font les titres et le gras. Ton texte s’enregistre seul, sans utiliser ton abonnement.</p>
</div>
