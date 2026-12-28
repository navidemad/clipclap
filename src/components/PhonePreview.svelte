<script lang="ts">
/* Écran de téléphone façon fil TikTok, pour juger une image, une scène ou le film comme il sera vu :
   colonne d'actions à droite, légende et recherche en bas, barre de navigation, sous-titres placés comme
   dans le montage (SUB_STYLE). Tailles et positions relevées sur des captures d'iPhone (DESIGN.md, section 11).
   Icônes génériques, ni logo ni marque. C'est le seul composant qui garde des
   couleurs fixes (blanc sur vidéo), comme l'application qu'il imite. */

import BatteryFull from '@lucide/svelte/icons/battery-full';
import Bookmark from '@lucide/svelte/icons/bookmark';
import ChevronRight from '@lucide/svelte/icons/chevron-right';
import House from '@lucide/svelte/icons/house';
import MessageSquare from '@lucide/svelte/icons/message-square';
import Music from '@lucide/svelte/icons/music';
import Plus from '@lucide/svelte/icons/plus';
import Search from '@lucide/svelte/icons/search';
import Signal from '@lucide/svelte/icons/signal';
import Smile from '@lucide/svelte/icons/smile';
import Tv from '@lucide/svelte/icons/tv';
import UserRound from '@lucide/svelte/icons/user-round';
import Users from '@lucide/svelte/icons/users';
import Wifi from '@lucide/svelte/icons/wifi';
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
  width = 365,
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
  /** Montre les zones que l'application recouvre ou rogne (approximatives) */
  safe?: boolean;
  /** Le téléphone et l'application. Sans eux, la vidéo entière, bords compris */
  chrome?: boolean;
  /** Largeur de la boîte 9:16 qui contient le téléphone, en pixels, ou « 100% » pour remplir sa colonne */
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
    'M12 21.5C9.5 19.8 1 14.4 1 8.3 1 4.9 3.6 2.5 6.7 2.5c2.2 0 4.2 1.2 5.3 3.1 1.1-1.9 3.1-3.1 5.3-3.1C20.4 2.5 23 4.9 23 8.3c0 6.1-8.5 11.5-11 13.2z',
  // Les trois points sont des trous : la vidéo se voit au travers.
  comment:
    'M12 2C5.9 2 1 6 1 11c0 4.9 4.7 8.9 10.6 9V23.2c4-1.5 11.4-5.7 11.4-12.2C23 6 18.1 2 12 2zM7 9.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3zm5 0a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3zm5 0a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3z',
  share: 'M13.2 2.3 23 11.3l-9.8 9v-5.1C7.5 15.2 4 16.9 1 20.8 1.7 13.6 6 8.2 13.2 7.5z',
};
// Compteurs d’une vidéo qui marche : les plus longs montrent jusqu’où va la colonne.
const rail: [keyof typeof ICONS | 'bookmark', string][] = [
  ['heart', '136,5 k'],
  ['comment', '541'],
  ['bookmark', '11,5 k'],
  ['share', '829'],
];
// Boutons du boîtier, en % de sa hauteur : action, volume, puis veille.
const BOUTONS = [
  { cote: 'gauche', haut: 17, taille: 3.5 },
  { cote: 'gauche', haut: 23.5, taille: 6.5 },
  { cote: 'gauche', haut: 31.5, taille: 6.5 },
  { cote: 'droite', haut: 26, taille: 10.5 },
];
</script>

<!-- La boîte reste en 9:16 avec ou sans téléphone : l'interrupteur ne déplace rien autour, et la vidéo garde sa lecture. -->
<figure class="relative m-0 grid aspect-[9/16] place-items-center [container-type:size]" style:width={typeof width === 'number' ? `${width}px` : width} aria-label="Aperçu sur téléphone">
  {#if chrome}
    {#each BOUTONS as { cote, haut, taille } (haut + cote)}
      <span class="absolute w-[1cqh] rounded-[.3cqh] bg-neutral-600" style:top="{haut}%" style:height="{taille}%" style:left={cote === 'gauche' ? 'calc(50% - 24.6cqh)' : undefined} style:right={cote === 'droite' ? 'calc(50% - 24.6cqh)' : undefined} aria-hidden="true"></span>
    {/each}
  {/if}
  <div class={['relative', chrome ? 'h-full w-[48.3cqh] rounded-[8.2cqh] bg-black p-[2.1cqh] ring-[.45cqh] ring-neutral-500 ring-inset' : 'size-full']}>
    <div class={['relative size-full overflow-hidden bg-black', chrome ? 'rounded-[6.2cqh]' : 'rounded-[26px] ring-1 ring-border-strong']}>
      <div class={['relative overflow-hidden', chrome ? 'h-[90.5%]' : 'h-full']}>
        <div class="absolute left-1/2 aspect-[9/16] h-full -translate-x-1/2 overflow-hidden bg-sunk [container-type:size]">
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
            <div class="pointer-events-none absolute inset-x-0 bottom-0 h-[28%] bg-linear-to-t from-black/55 to-transparent" aria-hidden="true"></div>
            <!-- L'écran du téléphone, plus étroit que la vidéo : l'application en rogne les bords. -->
            <div class="pointer-events-none absolute inset-y-0 text-white [text-shadow:0_1px_3px_rgba(0,0,0,.5)]" style:left="{Z.bords}%" style:right="{Z.bords}%" aria-hidden="true">
              <div class="absolute inset-x-[4%] top-[3%] flex h-[2.4cqh] items-center justify-between pr-[5%] pl-[9%] text-[2cqh] font-semibold">
                <span>9:41</span>
                <span class="flex items-center gap-[.6cqh]"><Signal class="size-[1.9cqh]" strokeWidth={3} /><Wifi class="size-[1.9cqh]" strokeWidth={3} /><BatteryFull class="size-[2.6cqh]" /></span>
              </div>
              <div class="absolute inset-x-[4%] top-[9%] flex h-[4.2cqh] items-center gap-[1.6cqh] text-[1.9cqh] font-semibold whitespace-nowrap">
                <Tv class="size-[3cqh] shrink-0" />
                <!-- Les onglets de gauche s'effacent sous le bord, comme dans l'application. -->
                <span class="flex h-full min-w-0 flex-1 items-center justify-end gap-[1.7cqh] overflow-hidden mask-[linear-gradient(to_right,transparent,black_12%)]">
                  <span class="opacity-75">Explorer</span><span class="opacity-75">Abonnements</span><span class="opacity-75">Boutique</span>
                  <span class="relative after:absolute after:inset-x-1/4 after:-bottom-[.5cqh] after:h-[.25cqh] after:rounded-full after:bg-white">Pour toi</span>
                </span>
                <Search class="size-[2.8cqh] shrink-0" />
              </div>
              <div class="absolute right-[2.2%] bottom-[6.3%] grid w-[11%] justify-items-center gap-[2.7cqh]">
                <span class="-mb-[.3cqh] grid size-[4.4cqh] place-items-center rounded-full bg-white/20"><Smile class="size-[3cqh]" /></span>
                <span class="relative mb-[1.4cqh] grid size-[5.6cqh] place-items-center rounded-full bg-neutral-600 text-[2.6cqh] font-bold ring-[.15cqh] ring-white">
                  {author.slice(0, 1).toUpperCase()}
                  <span class="absolute -bottom-[1.4cqh] grid size-[2.7cqh] place-items-center rounded-full bg-white text-black"><Plus class="size-[2cqh]" strokeWidth={3} /></span>
                </span>
                {#each rail as [icon, count] (icon)}
                  <span class="grid justify-items-center gap-[.25cqh] text-[1.55cqh] leading-[1.8cqh] font-medium whitespace-nowrap">
                    {#if icon === 'bookmark'}<Bookmark class="size-[3.6cqh] fill-white" />
                    {:else}<svg viewBox="0 0 24 24" class="size-[3.6cqh] fill-white/95"><path d={ICONS[icon]} /></svg>{/if}
                    {count}
                  </span>
                {/each}
                <span class="grid size-[5cqh] place-items-center rounded-full bg-neutral-900 ring-[.9cqh] ring-neutral-800 ring-inset"><Music class="size-[1.9cqh]" /></span>
              </div>
              <div class="absolute bottom-[5.6%] left-[3%] grid w-[72%] justify-items-start gap-[1cqh] text-[1.85cqh] leading-[2.5cqh]">
                <div class="grid max-w-full gap-[.6cqh]">
                  <b class="truncate text-[2cqh] font-semibold">{author}</b>
                  {#if caption}<span class="line-clamp-2 opacity-85">{caption}</span>{/if}
                </div>
                <span class="rounded-[.3cqh] bg-white/25 px-[.7cqh] text-[1.35cqh] leading-[2.1cqh] font-medium">Contient du contenu généré par l’IA</span>
                <span class="flex max-w-full items-center gap-[.7cqh] leading-[2.2cqh]"><Music class="size-[1.7cqh] shrink-0" /><span class="truncate">{sound}</span></span>
              </div>
            </div>
            <div class="pointer-events-none absolute inset-x-0 bottom-0 flex h-[4.5%] items-center gap-[.8cqh] bg-black/35 text-[1.7cqh] font-semibold text-white" style:padding-inline="{Z.bords + 3}%" aria-hidden="true">
              <Search class="size-[2cqh] shrink-0" /><span class="grow">Rechercher · partie 2</span><ChevronRight class="size-[2cqh] shrink-0" />
              <span class="absolute bottom-[.15cqh] h-[.2cqh] rounded-full bg-white/40" style:inset-inline="{Z.bords + 3}%"></span>
            </div>
          {/if}

          {#if safe}
            <!-- Zones approximatives : ce que l'interface couvre, et les bords qu'un téléphone allongé rogne. -->
            <div class="pointer-events-none absolute inset-0" aria-hidden="true">
              <div class="absolute inset-x-0 top-0 bg-danger/35" style:height="{Z.top}%"></div>
              <div class="absolute left-0 bg-danger/35" style:top="{Z.top}%" style:bottom="{Z.bottom}%" style:width="{Z.bords}%"></div>
              <div class="absolute right-0 bg-danger/35" style:top="{Z.top}%" style:height="{Z.colonne[0].de - Z.top}%" style:width="{Z.bords}%"></div>
              {#each Z.colonne as { de, a, largeur } (de)}
                <div class="absolute right-0 bg-danger/35" style:top="{de}%" style:height="{a - de}%" style:width="{largeur}%"></div>
              {/each}
              <div class="absolute inset-x-0 bottom-0 bg-danger/35" style:height="{Z.bottom}%"></div>
            </div>
          {/if}
        </div>
      </div>
      {#if chrome}
        <nav class="h-[6%] bg-black text-white [container-type:size]" aria-hidden="true">
          <div class="grid h-[13cqw] grid-cols-5 items-center justify-items-center text-[2.5cqw] font-medium">
            <span class="grid justify-items-center gap-[.6cqw]"><House class="size-[5.6cqw] fill-white" />Accueil</span>
            <span class="grid justify-items-center gap-[.6cqw]"><Users class="size-[5.6cqw]" />Amis</span>
            <span class="grid h-[7.2cqw] w-[11cqw] place-items-center rounded-[2cqw] bg-white text-black"><Plus class="size-[5cqw]" strokeWidth={3} /></span>
            <span class="grid justify-items-center gap-[.6cqw]"><MessageSquare class="size-[5.6cqw]" />Messages</span>
            <span class="grid justify-items-center gap-[.6cqw]"><UserRound class="size-[5.6cqw]" />Profil</span>
          </div>
        </nav>
        <span class="absolute bottom-[1%] left-1/2 h-[.6%] w-[35%] -translate-x-1/2 rounded-full bg-white" aria-hidden="true"></span>
        <!-- L'îlot de la caméra : absent des captures d'écran, il cache pourtant ce morceau du film. -->
        <span class="absolute top-[1.4%] left-1/2 grid h-[4.2%] w-[31%] -translate-x-1/2 items-center justify-items-end rounded-full bg-black pr-[2.5%]" aria-hidden="true">
          <span class="size-[1.3cqh] rounded-full bg-neutral-900 ring-1 ring-neutral-800"></span>
        </span>
      {/if}
    </div>
  </div>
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
