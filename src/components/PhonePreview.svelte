<script lang="ts">
/* Écran de téléphone façon fil TikTok, pour juger une image, une scène ou le film comme il sera vu :
   colonne d'actions à droite, légende en bas, barre de navigation, sous-titres placés comme dans le
   montage (SUB_STYLE). Icônes génériques, ni logo ni marque. C'est le seul composant qui garde des
   couleurs fixes (blanc sur vidéo), comme l'application qu'il imite. */

import type { Snippet } from 'svelte';
import { ESPACE, type Groupe, REBOND } from '@/lib/ass';
import type { Mix } from '@/lib/mix';
import { emSousTitre, POLICE, SUB_STYLE, PHONE_ZONES as Z } from '@/lib/montage';

let {
  children,
  subtitle = '',
  groupe,
  temps = 0,
  author = 'toncompte',
  caption = '',
  sound = 'son original',
  safe = false,
  chrome = true,
  barre = chrome,
  width = 340,
  mix = SUB_STYLE,
}: {
  /** La vidéo ou l'image, en plein cadre 9:16 */
  children?: Snippet;
  /** Réplique entière. Les lecteurs d'écran la reçoivent aussi quand le film l'affiche mot par mot. */
  subtitle?: string;
  /** Mots affichés, et l'instant du film qui désigne celui qu'on entend */
  groupe?: Groupe;
  temps?: number;
  author?: string;
  caption?: string;
  sound?: string;
  /** Montre les zones que l'interface de l'application recouvre (approximatives) */
  safe?: boolean;
  /** Masque l'interface pour voir le cadre seul */
  chrome?: boolean;
  /** Barre de navigation sous le cadre : elle ne couvre rien, un lecteur s’en passe pour agrandir l’image */
  barre?: boolean;
  /** En pixels, ou « 100% » pour remplir sa colonne */
  width?: number | '100%';
  mix?: Mix;
} = $props();

// Sous-titres en unités de la hauteur du cadre (cqh), comme libass les place dans le film.
const k = 100 / SUB_STYLE.refHeight;
// Contour rond comme celui de libass : le trait de texte du navigateur laisse des pointes sous les lettres, sans pouvoir les arrondir.
const contour = $derived(
  Array.from({ length: 24 }, (_, i) => {
    const angle = (i * Math.PI) / 12;
    return `${(Math.cos(angle) * mix.outline * k).toFixed(3)}cqh ${(Math.sin(angle) * mix.outline * k).toFixed(3)}cqh 0 black`;
  }).join(', '),
);
const ICONS = {
  heart:
    'M12 21s-7.5-4.6-9.6-9.1C1 8.6 3 5 6.5 5c2 0 3.6 1.1 4.5 2.6l1 1.5 1-1.5C13.9 6.1 15.5 5 17.5 5 21 5 23 8.6 21.6 11.9 19.5 16.4 12 21 12 21z',
  comment: 'M4 5h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-9l-5 4v-4H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z',
  bookmark: 'M6 3h12a1 1 0 0 1 1 1v17l-7-4.5L5 21V4a1 1 0 0 1 1-1z',
  share: 'M14 4l7 7-7 7v-4c-5 0-8.5 1.5-11 5 1-5 4-9.5 11-10.5V4z',
};
const rail: [keyof typeof ICONS, string][] = [
  ['heart', '12,4 k'],
  ['comment', '318'],
  ['bookmark', '1 024'],
  ['share', '96'],
];
</script>

<figure class="m-0 grid gap-0 overflow-hidden rounded-[26px] bg-black ring-1 ring-border-strong" style:width={typeof width === 'number' ? `${width}px` : width} aria-label="Aperçu sur téléphone">
  <div class="relative aspect-[9/16] overflow-hidden bg-sunk [container-type:size]">
    <div class="absolute inset-0 [&>img]:size-full [&>img]:object-cover [&>video]:size-full [&>video]:object-cover">
      {@render children?.()}
    </div>

    {#if subtitle || groupe}
      <div
        class="pointer-events-none absolute text-center text-white"
        style:left="{(SUB_STYLE.marginL / SUB_STYLE.refWidth) * 100}%"
        style:right="{(SUB_STYLE.marginR / SUB_STYLE.refWidth) * 100}%"
        style:bottom="{mix.marginV * k}cqh"
        style:font-size="{emSousTitre(mix.font) * k}cqh"
        style:line-height={POLICE.ligne}
        style:letter-spacing="{(POLICE.espacement * 100) / SUB_STYLE.refWidth}cqw"
        style:color={mix.yellow?"yellow":"white"} style:font-family="{POLICE.nom}, sans-serif"
        style:text-shadow={contour}
      >
        <p class="m-0 {groupe ? 'sr-only' : ''}" aria-live="polite">{subtitle}</p>
        {#if groupe}
          <p class="m-0 flex items-baseline justify-center whitespace-nowrap" aria-hidden="true" style:font-size="{groupe.echelle}em"
            style:column-gap="{0.191 + ESPACE}em" style:--pointe="{REBOND.pointe / 100}em" style:--tenu="{REBOND.tenu / 100}em" style:--rebond="{REBOND.montee + REBOND.descente}ms">
            {#each groupe.mots as mot,i (i+'-'+mot.start)}
              {const dit = $derived(temps >= mot.start && temps < mot.end)}
              <span class={{ dit }} style:color={dit ? groupe.couleur : undefined}>{mot.text}</span>
            {/each}
          </p>
        {/if}
      </div>
    {/if}

    {#if chrome}
      <div class="pointer-events-none absolute inset-0 text-white [text-shadow:0_1px_3px_rgba(0,0,0,.6)]" aria-hidden="true">
        <div class="absolute inset-x-0 top-[3%] flex justify-center gap-4 text-[3.2cqh] font-semibold">
          <span class="opacity-70">Abonnements</span>
          <span class="border-b-2 border-white pb-0.5">Pour toi</span>
        </div>
        <div class="absolute right-[3%] bottom-[22%] grid justify-items-center gap-[2.4cqh]">
          <span class="grid size-[7cqh] place-items-center rounded-full border-2 border-white bg-white/25 text-[3cqh] font-bold">{author.slice(0, 1).toUpperCase()}</span>
          {#each rail as [icon, count] (icon)}
            <span class="grid justify-items-center gap-0.5 text-[2.1cqh] font-semibold">
              <svg viewBox="0 0 24 24" class="size-[5.2cqh] fill-white"><path d={ICONS[icon]} /></svg>
              {count}
            </span>
          {/each}
        </div>
        <div class="absolute bottom-[3%] left-[4%] right-[18%] grid gap-[0.8cqh] text-[2.4cqh]">
          <b class="text-[2.7cqh]">@{author}</b>
          {#if caption}<span class="line-clamp-2">{caption}</span>{/if}
          <span class="truncate opacity-90">♪ {sound}</span>
        </div>
      </div>
    {/if}

    {#if safe}
      <!-- Zones approximatives couvertes par l'interface : ce qui s'y trouve risque d'être caché -->
      <div class="pointer-events-none absolute inset-0" aria-hidden="true">
        <div class="absolute inset-x-0 top-0 bg-danger/35" style:height="{Z.top}%"></div>
        <div class="absolute right-0 bg-danger/35" style:top="{Z.rightFrom}%" style:bottom="{100 - Z.rightTo}%" style:width="{Z.right}%"></div>
        <div class="absolute inset-x-0 bottom-0 bg-danger/35" style:height="{Z.bottom}%"></div>
      </div>
    {/if}
  </div>
  {#if barre}
    <nav class="flex h-11 items-center justify-around bg-black text-[11px] text-white/70" aria-hidden="true">
      <span class="text-white">Accueil</span><span>Explorer</span>
      <span class="grid h-6 w-9 place-items-center rounded-md bg-white text-base font-bold text-black">+</span>
      <span>Boîte</span><span>Profil</span>
    </nav>
  {/if}
</figure>
<style>
/* Même rebond que dans le film (buildAss) : le mot prononcé dépasse sa taille, puis la garde. */
@keyframes rebond {
  from { font-size: 1em; }
  47% { font-size: var(--pointe); }
}
.dit { font-size: var(--tenu); }
@media (prefers-reduced-motion: no-preference) {
  .dit { animation: rebond var(--rebond) linear; }
}
</style>
