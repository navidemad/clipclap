<script lang="ts">
import Brand from '../Brand.svelte';
import { card } from '../ui';
import { sections } from './exemples';
import { name } from './Legendes.svelte';

// Classes entières : Tailwind ne construit que ce qu’il lit dans le code.
const ECHELLE = ['w-1', 'w-2', 'w-3', 'w-4', 'w-5', 'w-6', 'w-8', 'w-10', 'w-12'];
const ROLES = [
  ['w-controle', 'controle', '8 px', 'dans un contrôle : icône et texte, boutons d’une rangée'],
  ['w-bloc', 'bloc', '12 px', 'dans une carte ou une section'],
  ['w-cartes', 'cartes', '20 px', 'entre cartes et colonnes, marge intérieure d’une carte'],
  ['w-sections', 'sections', '24 px', 'entre sections sans cadre'],
  ['w-page', 'page', '20 px', 'marge de page'],
];
const PANNEAUX = [
  ['w-(--colonne-vignette)', 'colonne-vignette', '72 px, vignette à côté de son texte'],
  ['w-(--panneau-fixe)', 'panneau-fixe', '240 px, menu ou lecteur d’appoint'],
  ['w-(--panneau-etroit)', 'panneau-etroit', '300 à 420 px, liste ou lecture'],
  ['w-(--panneau-large)', 'panneau-large', '336 à 520 px, inspecteur ou réglages'],
];
const COLORS: [string, string][] = [
  ['app', 'fond de page'],
  ['sunk', 'creux'],
  ['input', 'champ'],
  ['surface', 'surface de navigation'],
  ['card', 'carte'],
  ['card-hover', 'carte survolée'],
  ['raised', 'dialogues'],
  ['partie', 'parties de l’étape, dans le bandeau'],
  ['border-subtle', 'contour discret'],
  ['border-strong', 'traits'],
  ['border-field', 'contour des champs'],
  ['fg', 'texte'],
  ['fg-muted', 'texte secondaire'],
  ['fg-subtle', 'texte discret'],
  ['link', 'liens, focus'],
  ['accent', 'sélection'],
  ['accent-hover', 'sélection survolée'],
  ['accent-soft', 'sélection douce'],
  ['spark', 'étincelle, contour du style'],
  ['on-accent', 'texte sur accent'],
  ['disabled-bg', 'fond inactif'],
  ['disabled-fg', 'texte inactif'],
  ['success', 'prêt'],
  ['success-soft', 'fond prêt'],
  ['success-strong', 'numéro d’une étape terminée'],
  ['info', 'en cours'],
  ['info-soft', 'fond d’avancement'],
  ['warning', 'à surveiller'],
  ['warning-soft', 'fond à vérifier'],
  ['danger', 'échec'],
  ['danger-soft', 'fond d’alerte'],
  ['danger-fg', 'erreur du journal'],
  ['marque-claude', 'initiales de Claude'],
  ['marque-gpt', 'initiales de ChatGPT'],
  ['marque-grok', 'initiales de Grok'],
  ['marque-wan', 'initiales d’Happy Wan'],
  ['marque-seedance', 'initiales de Seedance'],
];
const hex = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(`--color-${name}`).trim();
const SIZES: [string, string][] = [
  ['text-xs', '13 px : libellés, aide'],
  ['text-sm', '15 px : corps'],
  ['text-lg', '18 px : titre de section'],
  ['text-xl', '24 px'],
  ['text-2xl', '32 px : titre d’écran'],
];
</script>

<section class="{card} grid gap-4" aria-labelledby="kBrand">
  <h2 id="kBrand" tabindex="-1" class="scroll-mt-6 text-lg font-semibold">{sections.kBrand}</h2>
  <div class="flex flex-wrap items-end gap-10">
    <Brand />
    {#each [64, 32, 16] as s (s)}
      <span class="grid justify-items-center gap-1 text-xs text-fg-muted"><img src="/logo.svg" alt="" width={s} height={s} />{s} px</span>
    {/each}
  </div>
  <p class="text-sm text-fg-muted">Un écran vertical qui est aussi un personnage, coiffé d’un clap, avec l’étincelle de l’IA. Le clap répond au nom ClipClap. Dégradé ultraviolet → pêche, comme l’action principale.</p>
</section>

<section class="{card} grid gap-4" aria-labelledby="kColors">
  <h2 id="kColors" tabindex="-1" class="scroll-mt-6 text-lg font-semibold">{sections.kColors}</h2>
  <div class="bg-drama rounded-control px-4 py-3 text-center font-semibold text-on-accent">Drama · Action principale</div>
  <div class="grid grid-cols-7 gap-3">
    {#each COLORS as [c, role] (c)}
      <div class="grid gap-1 text-xs">
        <span class="h-12 rounded-md ring-1 ring-border-strong" style:background="var(--color-{c})"></span>
        <b>{c}</b>
        <span class="text-fg-muted">{role}</span>
        <span class="text-fg-muted tabular-nums">{hex(c)}</span>
      </div>
    {/each}
  </div>
</section>

<section class="{card} grid gap-3" aria-labelledby="kType">
  <h2 id="kType" tabindex="-1" class="scroll-mt-6 text-lg font-semibold">{sections.kType}</h2>
  <p class="font-display text-lg font-bold">Unbounded, nom de ClipClap</p>
  {#each SIZES as [cls, desc] (cls)}
    <p class="{cls} flex items-baseline gap-3">Onest : la robe a disparu {@render name(`${cls}, ${desc}`)}</p>
  {/each}
</section>

<section class="{card} grid gap-4" aria-labelledby="kSpace">
  <h2 id="kSpace" tabindex="-1" class="scroll-mt-6 text-lg font-semibold">{sections.kSpace}</h2>
  <div class="flex items-end gap-sections">
    {#each ECHELLE as w (w)}<span class="grid justify-items-center gap-1 text-xs text-fg-muted tabular-nums"><span class="h-8 rounded-xs bg-accent {w}"></span>{Number(w.slice(2)) * 4} px</span>{/each}
  </div>
  <dl class="grid gap-controle text-sm">
    {#each ROLES as [w, nom, valeur, usage] (nom)}
      <div class="flex items-center gap-bloc"><dt class="flex w-60 items-center gap-controle"><span class="h-4 rounded-xs bg-accent {w}"></span>{@render name(nom)} {valeur}</dt><dd class="text-fg-muted">{usage}</dd></div>
    {/each}
  </dl>
  <div class="grid gap-controle text-xs">
    {#each PANNEAUX as [w, nom, usage] (nom)}
      <div class="flex items-center gap-bloc"><span class="h-8 shrink-0 rounded-md border border-border-strong bg-raised {w}"></span>{@render name(nom)}<span class="text-fg-muted">{usage}</span></div>
    {/each}
  </div>
</section>
