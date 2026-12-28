<script lang="ts">
import { onMount, tick } from 'svelte';
import { COULEUR_HORS_CHAMP } from '@/lib/couleurs';
import {
  choixMontres,
  contoursMontres,
  defaultMix,
  fontChoices,
  type Mix,
  margeScene,
  marginVChoices,
  outlineChoices,
  scenesNommees,
  taillesMontrees,
} from '@/lib/mix';
import { groupeA, groupesMots } from '@/lib/motsSousTitres';
import { norm, parlant, subtitleCues } from '@/lib/parse';
import { production } from '@/lib/production.svelte';
import MusicLibrary from './MusicLibrary.svelte';
import PhonePreview from './PhonePreview.svelte';
import { card, fieldInline, hint } from './ui';
import Button from './ui/Button.svelte';
import VignetteSousTitre from './VignetteSousTitre.svelte';

// Musique et sous-titres du film, sans dialogue (DESIGN.md, « Musique et sous-titres ») : dans Produire, le panneau
// prend la colonne de l’inspecteur (`inspecteur`) avec son téléphone témoin ; au Montage (`montage`), le lecteur du film joue
// ce rôle en grand et montre le réglage en cours (`draft`), sans la musique qui y a son bloc.
let {
  demo = false,
  montage = false,
  inspecteur = false,
  draft = $bindable({ ...defaultMix }),
  onmontrer,
  onclose = () => {},
}: {
  demo?: boolean;
  montage?: boolean;
  inspecteur?: boolean;
  draft?: Mix;
  /** Au montage : place le lecteur sur l’instant du film où le réglage se juge le mieux */
  onmontrer?: (temps: number) => void;
  onclose?: () => void;
} = $props();
const titre = $derived(montage ? 'Sous-titres et coupe' : 'Musique et sous-titres');
const uid = $props.id();
let panel = $state<HTMLElement>();
const cues = $derived(subtitleCues(production.timeline));
let example = $state(-1);
const line = $derived.by(() => {
  const longest = cues[example] ?? cues.reduce((a, b) => (a.text.length >= b.text.length ? a : b), cues[0]);
  if (longest) return { subtitle: longest.text, image: production.urls['scene:' + production.timeline[longest.scene].n], cue: longest };
  return { subtitle: 'Exemple de sous-titres', image: production.urls['scene:1'] };
});

const deplacees = $derived(Object.keys(draft.positions ?? {}));
// Une scène choisie se montre à sa place dans le film. La réplique la plus longue montre la position du film, celle qu’on règle ici.
const temoin = $derived({ ...draft, marginV: margeScene(draft, cues[example] && production.timeline[cues[example].scene].n) });
// Le téléphone rejoue la réplique choisie, au rythme du film.
const parlants = $derived.by(() => {
  const dits = new Set(
    cues
      .map((c) => parlant(c.qui, production.pkg?.chars ?? [])?.name)
      .filter(Boolean)
      .map((n) => norm(n)),
  );
  return production.couleursAvec(draft).filter((c) => dits.has(c.cle));
});
const groupes = $derived.by(() => {
  if (!draft.mots) return [];
  if (line.cue) {
    const { start, end } = line.cue;
    return production.groupes(production.timeline, draft).filter((g) => g.start >= start - 0.001 && g.end <= end + 0.001);
  }
  return groupesMots([{ vid: `RÉPLIQUE 1 — EXEMPLE : "${line.subtitle}"`, dur: 2.4 }], draft.font, () => COULEUR_HORS_CHAMP);
});
// Les vignettes disent toutes la même chose : seul le réglage change de l’une à l’autre.
const EXEMPLE = 'Regarde bien';
const exemple = (font: number) =>
  groupesMots([{ vid: `RÉPLIQUE 1 — EXEMPLE : "${EXEMPLE}"`, dur: 1 }], font, () => parlants[0]?.couleur ?? COULEUR_HORS_CHAMP)[0];
const vignette = (reglage: Partial<Mix>) => {
  const mix = { ...draft, ...reglage };
  const mots = mix.mots ? exemple(mix.font) : undefined;
  return { mix, mots, temps: mots?.mots.at(-1)?.start, texte: EXEMPLE, image: line.image };
};
const groupesVignettes = $derived([
  {
    nom: 'Affichage',
    choix: [
      [true, 'Mot par mot'],
      [false, 'Phrase entière'],
    ].map(([mots, nom]) => ({ nom, reglage: { mots } as Partial<Mix> })),
  },
  {
    nom: 'Couleur',
    choix: [
      [false, 'Blanc'],
      [true, 'Jaune'],
    ].map(([yellow, nom]) => ({ nom, reglage: { yellow } as Partial<Mix> })),
  },
  {
    nom: 'Taille',
    choix: choixMontres(fontChoices, taillesMontrees, draft.font).map(([font, nom]) => ({ nom, reglage: { font } as Partial<Mix> })),
  },
  {
    nom: 'Contour',
    choix: choixMontres(outlineChoices, contoursMontres, draft.outline).map(([outline, nom]) => ({
      nom,
      reglage: { outline } as Partial<Mix>,
    })),
  },
  { nom: 'Position', entier: true, choix: marginVChoices.map(([marginV, nom]) => ({ nom, reglage: { marginV } as Partial<Mix> })) },
]);
const actuel = (reglage: Partial<Mix>) => Object.entries(reglage).every(([cle, valeur]) => draft[cle as keyof Mix] === valeur);
let temps = $state(0);
$effect(() => {
  const debut = groupes[0]?.start ?? 0;
  const fin = groupes[groupes.length - 1]?.end ?? 0;
  temps = debut;
  if (!groupes.length || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const depart = performance.now();
  const horloge = setInterval(() => {
    temps = debut + (((performance.now() - depart) / 1000) % (fin - debut));
  }, 50);
  return () => clearInterval(horloge);
});
let busy = $state(false);
let error = $state('');
const wait = $derived(busy ? 'Attends la fin de l’enregistrement.' : undefined);
// Fermer rend le focus au bouton d’ouverture, qui réapparaît à la place du panneau.
async function fermer() {
  if (busy) return;
  onclose();
  await tick();
  document.getElementById('ouvrirMixage')?.focus();
}
onMount(() => {
  if (!demo) panel?.querySelector<HTMLElement>('h3')?.focus();
  draft = { ...production.mix };
  const premier = line.cue && production.groupes(production.timeline, draft).find((g) => g.end > (line.cue?.start ?? 0));
  if (premier) onmontrer?.((premier.start + premier.end) / 2);
});
async function save() {
  if (busy) return;
  busy = true;
  error = '';
  try {
    if (!demo && !(await production.setMix(draft))) error = 'Réglages non enregistrés. Vérifie l’espace disponible.';
  } finally {
    busy = false;
  }
  if (!error && !demo) await fermer();
}
</script>
<!-- svelte-ignore a11y_no_noninteractive_element_interactions (Échap annule, sauf dans la bibliothèque de musiques) -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex (défilement clavier dans l’inspecteur) -->
<section bind:this={panel} aria-label={titre} tabindex="0" class="grid gap-bloc {inspecteur ? `${card} sticky top-sous-bandeau col-start-2 row-span-4 row-start-1 max-h-fenetre-libre overflow-y-auto` : ''}"
  onkeydown={(e) => { if (e.key === 'Escape' && !(e.target as Element).closest('dialog')) { e.preventDefault(); fermer(); } }}>
  <h3 id="mixTitle" tabindex="-1" class="text-lg font-semibold">{titre}</h3>
  <form class="grid gap-4" onsubmit={e=>{e.preventDefault();save()}}>
    {#if !montage}
      <div class="justify-self-center"><PhonePreview width={305} mix={temoin} subtitle={line.subtitle} groupe={groupeA(groupes, temps)} {temps}>
        {#if line.image}<img src={line.image} alt="Décor de la scène"/>
        {:else}<div class="size-full bg-linear-to-b from-link to-sunk"></div>{/if}
      </PhonePreview></div>
    {/if}
    <div class="grid min-w-0 gap-4 text-sm">
      {#if !montage}
        <fieldset disabled={busy} class="grid min-w-0 gap-2">
          <legend class="mb-1 font-semibold">Musique TikTok</legend>
          <MusicLibrary {demo}/>
        </fieldset>
      {/if}
      <div class="flex flex-wrap gap-x-sections gap-y-4">
        {#each groupesVignettes as { nom, choix, entier } (nom)}
          <fieldset disabled={busy} class="min-w-0">
            <legend class="mb-2 font-semibold">{nom}</legend>
            <div class="flex flex-wrap gap-3">
              {#each choix as { nom: valeur, reglage } (valeur)}
                <VignetteSousTitre nom={String(valeur)} groupe="{uid}-{nom}" {entier} choisi={actuel(reglage)} onchoisir={() => { draft = { ...draft, ...reglage }; }} {...vignette(reglage)} />
              {/each}
            </div>
          </fieldset>
        {/each}
      </div>
      {#if deplacees.length}<p class={hint}>Position réglée à part : {scenesNommees(deplacees)}. Pour la changer, ouvre « Sous-titres » dans la fiche de la scène.</p>{/if}
      {#if draft.mots && parlants.length}
        <fieldset disabled={busy} class="grid gap-2">
          <legend class="mb-1 font-semibold">Mot prononcé</legend>
          <div class="flex flex-wrap gap-x-4 gap-y-2">
            {#each parlants as { cle, nom, couleur } (cle)}
              <label class="flex items-center gap-2"><input type="color" class="h-8 w-10 cursor-pointer rounded-control border border-border-field bg-input p-1" value={couleur}
                oninput={(e)=>{draft.couleurs={...draft.couleurs,[cle]:e.currentTarget.value}}}/>{nom}</label>
            {/each}
          </div>
          <p class={hint}>{draft.couleurs ? 'Tes couleurs remplacent celles des planches.' : 'Le mot prononcé prend la couleur du personnage. Si deux couleurs se ressemblent, ClipClap en choisit de bien distinctes.'}</p>
          {#if draft.couleurs}<Button variant="ghost" size="sm" class="justify-self-start" onclick={()=>{draft.couleurs=undefined}}>Reprendre les couleurs des planches</Button>{/if}
        </fieldset>
      {/if}
      <label class="flex items-center gap-2"><input type="checkbox" class="size-5 shrink-0 accent-link" disabled={busy} bind:checked={draft.couper}/> Couper les blancs au début et à la fin des scènes</label>
      {#if !montage && cues.length>1}<label class="grid min-w-0 gap-1">Tester le cadrage<select class="{fieldInline} min-w-0 max-w-full" bind:value={example}>
        <option value={-1}>Réplique la plus longue</option>{#each cues as cue,i (i)}<option value={i}>Scène {cue.scene+1} · {cue.text.slice(0,55)}</option>{/each}</select></label>{/if}
      {#if error}<p role="alert" class="text-danger">{error}</p>{/if}
      <div class="flex flex-wrap items-center gap-2">
        <Button disabled={busy} title={wait} onclick={fermer}>Annuler</Button>
        <Button type="submit" variant="primary" class="ml-auto" disabled={busy} title={wait}>{busy?'Patiente…':'Enregistrer les réglages'}</Button>
      </div>
    </div>
  </form>
</section>
