<script lang="ts">
import Check from '@lucide/svelte/icons/check';
import type { Groupe } from '@/lib/ass';
import type { Mix } from '@/lib/mix';
import PhonePreview from './PhonePreview.svelte';

// Un réglage des sous-titres, montré avec le vrai rendu du film : le téléphone entier pour la position, sinon un gros plan du texte.
let {
  nom,
  groupe,
  choisi,
  onchoisir,
  mix,
  image,
  mots,
  temps = 0,
  texte = '',
  entier = false,
}: {
  nom: string;
  /** Nom du groupe de boutons radio */
  groupe: string;
  choisi: boolean;
  onchoisir: () => void;
  mix: Mix;
  image?: string;
  mots?: Groupe;
  temps?: number;
  texte?: string;
  entier?: boolean;
} = $props();
const LARGEUR = 184;
// Assez petit pour que la taille « Maximum » tienne. Le bas du texte reste à 30 px du bord, quelle que soit la position réglée.
const bas = $derived(30 - (mix.marginV / 288) * LARGEUR * (16 / 9));
</script>

<label class="grid cursor-pointer justify-items-center gap-1 text-xs {choisi ? 'text-fg' : 'text-fg-muted hover:text-fg'}">
  <input type="radio" class="peer sr-only" name={groupe} checked={choisi} onchange={onchoisir} />
  <span class="relative block overflow-hidden rounded-md bg-sunk ring-1 ring-border-strong peer-checked:ring-2 peer-checked:ring-link peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-link {entier ? 'w-20' : 'h-20 w-32'}" aria-hidden="true">
    <span class="pointer-events-none {entier ? 'block' : 'absolute left-1/2 block -translate-x-1/2'}" style:width={entier ? undefined : `${LARGEUR}px`} style:bottom={entier ? undefined : `${bas}px`}>
      <PhonePreview {mix} subtitle={texte} groupe={mots} {temps} chrome={false} width="100%">
        {#if image}<img src={image} alt="" />{:else}<div class="size-full bg-linear-to-b from-link to-sunk"></div>{/if}
      </PhonePreview>
    </span>
  </span>
  <span class="flex items-center gap-1 {choisi ? 'font-semibold' : ''}">{#if choisi}<Check size={14} aria-hidden="true" />{/if}{nom}</span>
</label>
