<script lang="ts">
import MessageCircle from '@lucide/svelte/icons/message-circle';
import { production } from '@/lib/production.svelte';

// Une réplique se reconnaît d’un coup d’œil : qui parle, dans sa couleur des sous-titres, et le texte entre guillemets.
// Sans voix reconnue, ni nom ni couleur : ClipClap ne devine pas qui parle.
let {
  nom,
  texte,
  couleur,
  seule = false,
}: {
  nom: string;
  texte: string /** Pour le Kit ; sinon la couleur du personnage dans le film. */;
  couleur?: string /** Le personnage est déjà choisi : son nom n’est plus que lu, sa couleur reste. */;
  seule?: boolean;
} = $props();
// L’IA met une espace ordinaire avant « ! » : le signe partirait seul à la ligne.
const propos = $derived(texte.replace(/ (?=[!?;:])/g, '\u00a0'));
const teinte = $derived(couleur ?? (nom ? production.couleurs.find((c) => c.nom === nom)?.couleur : undefined));
</script>

<blockquote class="relative grid gap-1 overflow-hidden rounded-md bg-sunk py-2 pr-3 pl-4 [overflow-wrap:anywhere]">
  <span class="absolute inset-y-0 left-0 w-1 bg-border-field" style:background={teinte}></span>
  {#if nom}<strong class={seule ? 'sr-only' : 'flex items-center gap-1 text-xs'} style:color={teinte}><MessageCircle size={14} aria-hidden="true" />{nom}</strong>{/if}
  <p class="text-base">«&nbsp;{propos}&nbsp;»</p>
</blockquote>
