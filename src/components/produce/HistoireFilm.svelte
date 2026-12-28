<script lang="ts">
import ArrowLeft from '@lucide/svelte/icons/arrow-left';
import AudioLines from '@lucide/svelte/icons/audio-lines';
import FileText from '@lucide/svelte/icons/file-text';
import ImageIcon from '@lucide/svelte/icons/image';
import Languages from '@lucide/svelte/icons/languages';
import MessagesSquare from '@lucide/svelte/icons/messages-square';
import UserRound from '@lucide/svelte/icons/user-round';
import { reportIssue } from '@/lib/feedback.svelte';
import { termesDeVoix } from '@/lib/ficheFilm';
import { histoire, verrouCommun } from '@/lib/histoire';
import type { Package } from '@/lib/parse';
import { production } from '@/lib/production.svelte';
import { durationLabel, sceneCount, sentenceStart } from '@/lib/text';
import { texteDuFilm } from '@/lib/texteBrut';
import DialogueEditor from '../DialogueEditor.svelte';
import Replique from '../Replique.svelte';
import TexteDialog from '../TexteDialog.svelte';
import { carteListe, sectionHead } from '../ui';
import Button from '../ui/Button.svelte';

// Page Histoire d’un film en production (DESIGN.md, « Histoire du film ») : les scènes avec leurs dialogues, sans onglets.
// Un clic sur un personnage montre sa voix et ne garde que ce qu’il dit, en liste compacte. Les trois onglets Personnages, Adaptation
// et Scénario restent ceux de l’écriture, dans Créer.
let {
  film,
  onview,
  retour,
  onretour,
}: { film: Package; onview: (src: string, video: boolean, imageKey?: string) => void; retour: string; onretour: () => void } = $props();

const { personnages, scenes } = $derived(histoire(film));
const durees = $derived(new Map(production.timeline.map((s) => [s.n, s.dur])));
const verrou = $derived(verrouCommun(scenes.filter((s) => s.lines.length).map((s) => production.dialogueLock(s.scene.n))));
const total = $derived(scenes.reduce((n, s) => n + s.lines.length, 0));
let fenetre = $state<TexteDialog>();
let choix = $state('');
const choisi = $derived(personnages.find((p) => p.nom === choix));
const siennes = $derived(scenes.filter((s) => s.lines.some((l) => l.name === choisi?.nom)));
const ouvrirConsigne = (n: number, notes: string[]) =>
  fenetre?.open({
    titre: `Consigne pour l’IA · Scène ${n}`,
    aide: 'Ce texte s’adresse aux IA d’images et de vidéos, surtout en anglais. Les répliques se lisent et se corrigent dans l’histoire.',
    nom: `Consigne de la scène ${n}, en anglais`,
    texte: notes.join('\n\n'),
    copier: 'Copier la consigne',
    copie: 'Consigne copiée',
  });
async function ouvrirTexte() {
  try {
    const { texte, original } = await texteDuFilm(film.id);
    fenetre?.open({
      titre: 'Texte complet du scénario',
      aide: original
        ? 'Le scénario tel que l’IA l’a écrit, d’un seul bloc. Tes corrections faites ensuite n’y sont pas.'
        : 'Le scénario enregistré dans ce film, d’un seul bloc, avec tes corrections. La réponse d’origine de l’IA n’a pas été gardée.',
      nom: 'Texte complet du scénario',
      texte,
      copier: 'Copier le texte',
      copie: 'Texte copié',
      long: true,
    });
  } catch {
    reportIssue('Texte du scénario illisible. Redémarre ClipClap, puis réessaie.');
  }
}
const compte = (n: number) => `${n || 'Aucune'} réplique${n > 1 ? 's' : ''}`;
const couleur = (nom: string) => production.couleurs.find((c) => c.nom === nom)?.couleur;
const image = (out: string) => (production.ready[out] ? production.urls[out] : undefined);
const filtre =
  'flex items-center gap-bloc rounded-card border border-border-subtle bg-card py-2 pr-4 pl-2 text-left hover:border-border-field aria-pressed:border-accent aria-pressed:bg-accent-soft';
</script>

{#snippet vignette(out: string, nom: string, forme: string, texte = true)}
  {const src = $derived(image(out))}
  {#if src}
    <button type="button" class="{forme} overflow-hidden rounded-md bg-sunk" aria-label="Agrandir : {nom}" onclick={() => onview(src, false, out)}>
      <img {src} alt="" class="size-full object-cover object-top" />
    </button>
  {:else}
    <div class="{forme} grid place-items-center rounded-md border border-dashed border-border-strong bg-sunk p-1 text-center text-xs text-fg-subtle">
      {#if out.startsWith('char:')}<UserRound size={24} strokeWidth={1.25} aria-hidden="true" /><span class="sr-only">Planche à venir</span>{:else if texte}Image à venir{:else}<ImageIcon size={16} strokeWidth={1.25} aria-hidden="true" /><span class="sr-only">Image à venir</span>{/if}
    </div>
  {/if}
{/snippet}

<section aria-labelledby="tHistoire" class="grid gap-cartes [overflow-wrap:anywhere]">
  <div class={sectionHead}>
    <h2 id="tHistoire" tabindex="-1" class="text-lg font-semibold">Histoire</h2>
    <span class="grow text-sm text-fg-muted">{sceneCount(scenes.length)} · {production.durationSummary}</span>
    <Button size="sm" variant="ghost" aria-haspopup="dialog" onclick={ouvrirTexte}><FileText size={16} aria-hidden="true" />Lire le texte complet</Button>
    <Button size="sm" onclick={onretour}><ArrowLeft size={16} aria-hidden="true" />{retour}</Button>
  </div>
  {#if verrou}<p class="text-sm text-fg-muted">{verrou}</p>{/if}
  {#if personnages.length}
    <div class="grid gap-2">
      <p class="text-sm text-fg-muted">Clique un personnage pour ne lire que ce qu’il dit.</p>
      <div class="flex flex-wrap gap-bloc" role="group" aria-label="Qui parle">
        <button type="button" class={filtre} aria-pressed={!choisi} onclick={() => (choix = '')}>
          <span class="grid size-12 shrink-0 place-items-center rounded-md bg-sunk text-link"><MessagesSquare size={20} aria-hidden="true" /></span>
          <span class="grid text-xs"><b class="text-sm font-semibold">Tout le monde</b><span class="text-fg-muted">{compte(total)}</span></span>
        </button>
        {#each personnages as { nom, out, repliques } (out)}
          {const src = $derived(image(out))}
          <button type="button" class={filtre} aria-pressed={choisi?.nom === nom} onclick={() => (choix = nom)}>
            <span class="grid size-12 shrink-0 place-items-center overflow-hidden rounded-md bg-sunk text-fg-subtle">
              {#if src}<img {src} alt="" class="size-full object-cover object-top" />{:else}<UserRound size={20} aria-hidden="true" />{/if}
            </span>
            <span class="grid text-xs"><b class="text-sm font-semibold" style:color={couleur(nom)}>{nom}</b><span class="text-fg-muted">{compte(repliques)}</span></span>
          </button>
        {/each}
      </div>
    </div>
  {:else}<p class="text-sm text-fg-muted">Ce scénario ne précise pas les personnages.</p>{/if}
  {#if choisi}
    <article class="{carteListe} grid grid-cols-[auto_minmax(0,1fr)] items-start gap-cartes text-sm" aria-label="Personnage choisi">
      {@render vignette(choisi.out, `planche de ${choisi.nom}`, 'aspect-[3/4] w-34')}
      <div class="grid content-start gap-bloc">
        <div class="grid gap-1"><h3 class="text-lg font-semibold">{choisi.nom}</h3><p class="text-fg-muted">{choisi.char.desc}</p></div>
        {#if choisi.char.voice}
          <div class="grid gap-1">
            <h4 class="flex items-center gap-2 font-semibold"><AudioLines size={18} class="text-link" aria-hidden="true" />Sa voix</h4>
            <p class="max-w-[90ch] text-fg-muted">{#each termesDeVoix(choisi.char.voice) as { texte, fort }, i (i)}{#if fort}<strong class="text-link">{texte}</strong>{:else}{texte}{/if}{/each}</p>
          </div>
        {/if}
        <p role="status">{choisi.repliques ? `${compte(choisi.repliques)} dans ${sceneCount(siennes.length)}.` : 'Aucune réplique à son nom.'}</p>
      </div>
    </article>
  {/if}
  {#if choisi}
    <!-- Relire un rôle : une scène par ligne, sans résumé ni consigne. L’image ne sert plus qu’à se repérer. -->
    {#if siennes.length}
      <ol class="{carteListe} grid min-w-0 divide-y divide-border-subtle py-0 text-sm" aria-label="Scènes de l’histoire">
        {#each siennes as { scene, lines } (scene.n)}
          <li>
            <article class="grid grid-cols-[auto_var(--panneau-fixe)_minmax(0,1fr)_auto] items-center gap-x-cartes gap-y-bloc py-2" aria-label="Scène {scene.n}">
              {@render vignette(`scene:${scene.n}`, `image de départ, scène ${scene.n}`, 'aspect-[9/16] w-10', false)}
              <h3 class="grid"><span class="text-xs text-fg-muted">Scène {scene.n} · {durationLabel(durees.get(scene.n) ?? scene.dur)}</span><span class="font-semibold">{scene.title}</span></h3>
              <div class="grid min-w-0 gap-1">
                {#each lines.filter((l) => l.name === choisi.nom) as { name, text }, i (i)}<Replique nom={name} texte={text} seule />{/each}
              </div>
              {#if verrou}<span></span>{:else}<DialogueEditor {scene} demo={false} noms={lines.map((l) => l.name)} ligne />{/if}
            </article>
          </li>
        {/each}
      </ol>
    {/if}
  {:else}
    <!-- Deux colonnes : l’ordre se lit de gauche à droite, et le numéro de la scène ouvre chaque carte. -->
    <ol class="grid min-w-0 grid-cols-2 gap-cartes" aria-label="Scènes de l’histoire">
      {#each scenes as { scene, lines, notes } (scene.n)}
        <li>
          <article class="{carteListe} grid h-full grid-cols-[auto_minmax(0,1fr)] items-start gap-cartes text-sm">
            {@render vignette(`scene:${scene.n}`, `image de départ, scène ${scene.n}`, 'aspect-[9/16] w-45')}
            <div class="grid content-start gap-bloc">
              <div class="grid gap-1">
                <h3 class="text-base font-semibold">Scène {scene.n} · {scene.title} · <span class="font-normal text-fg-muted">{durationLabel(durees.get(scene.n) ?? scene.dur)}</span></h3>
                {#if scene.change}<p class="text-fg-muted">{sentenceStart(scene.change)}</p>{/if}
              </div>
              {#each lines as { name, text }, i (i)}<Replique nom={name} texte={text} />{:else}<p class="text-fg-muted">Aucune réplique reconnue.</p>{/each}
              {#if lines.length && !verrou}<DialogueEditor {scene} demo={false} noms={lines.map((l) => l.name)} />{/if}
              {#if notes.length}
                <Button size="sm" variant="ghost" class="justify-self-start" aria-haspopup="dialog" aria-label="Consigne pour l’IA, en anglais · Scène {scene.n}" onclick={() => ouvrirConsigne(scene.n, notes)}><Languages size={16} aria-hidden="true" />Consigne pour l’IA, en anglais</Button>
              {/if}
            </div>
          </article>
        </li>
      {/each}
    </ol>
  {/if}
</section>
<TexteDialog bind:this={fenetre} />
