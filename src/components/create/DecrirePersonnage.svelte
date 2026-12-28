<script lang="ts">
import Check from '@lucide/svelte/icons/check';
import X from '@lucide/svelte/icons/x';
import { characterStyle } from '@/lib/characterStyles';
import type { Conseil } from '@/lib/recommandation';
import CharacterIdeas from '../CharacterIdeas.svelte';
import { dialogActions, field, label, pastille, puce } from '../ui';
import Button from '../ui/Button.svelte';
import Dialog from '../ui/Dialog.svelte';

// Description libre du style. Elle vaut pour tous les personnages du film : le premier exemple en montre plusieurs. Un seul champ fait foi : les exemples le remplissent, les idées le complètent.
let {
  remplace,
  conseil,
  busy,
  onutiliser,
}: {
  /** Style que la description remplacera */ remplace?: string;
  conseil?: Conseil['personnage'];
  busy?: string;
  onutiliser: (texte: string) => void;
} = $props();
let dialog = $state<HTMLDialogElement>();
let texte = $state('');
export function ouvrir(actuel: string) {
  texte = actuel;
  dialog?.showModal();
}

const rubriques = [
  { nom: 'Matière', idees: ['en verre soufflé', 'peau nacrée', 'en porcelaine peinte', 'en métal brossé'] },
  { nom: 'Tenue', idees: ['en costume de soirée', 'en tablier de cuisine', 'en survêtement coloré', 'en blouse d’infirmière'] },
  { nom: 'Caractère', idees: ['fier et susceptible', 'timide et maladroit', 'rusé et moqueur', 'tendre mais rancunier'] },
];
// Une image du catalogue par exemple. Le texte décrit son image : regarde-la avant de changer l’un ou l’autre.
const modeles: { styleId: string; texte: string; vue?: string }[] = [
  {
    styleId: 'chocolats',
    vue: 'inset(0 35% 0 0)',
    texte:
      'Des chocolats humanoïdes, chacun avec sa recette : un libraire en tablettes noires et écharpe turquoise, une praline en jupe de papier plissé, un chocolat blanc musclé et frimeur',
  },
  {
    styleId: 'drama-tasse',
    texte: 'Une tasse de café humanoïde, en porcelaine à motifs dorés, en costume trois-pièces brun, charmeur et sûr de lui',
  },
  {
    styleId: 'drama-cinema',
    texte: 'Une grand-mère citron humanoïde, peau jaune et ridée, lunettes et tablier de boulangère, tendre et émue',
  },
  {
    styleId: 'drama-oiseaux',
    texte: 'Une dame flamant rose humanoïde, plumes corail en chignon, en robe blanche à ceinture dorée, théâtrale et vite outrée',
  },
  {
    styleId: 'drama-cristalpop',
    texte: 'Une aubergine humanoïde, en cristal violet, polo blanc et pull noué sur les épaules, frimeur et moqueur',
  },
  { styleId: 'drama-expressif', texte: 'Un ananas humanoïde, peau jaune à écailles, en veste de livreur jaune, maladroit et vite paniqué' },
  {
    styleId: 'drama-cafards',
    texte: 'Une blatte humanoïde, carapace brune et brillante, en robe de satin vert, élégante et manipulatrice',
  },
];
const exemples = $derived<{ styleId: string; texte: string; vue?: string; pourquoi?: string }[]>(
  conseil
    ? [{ ...conseil, texte: conseil.description }, ...modeles.filter((m) => m.styleId !== conseil.styleId).slice(0, 5)]
    : modeles.slice(0, 6),
);
// « Qui, matière, tenue, caractère » : la virgule sépare les morceaux, comme dans les exemples.
const morceaux = $derived(
  texte
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean),
);
const ecrire = (m: string[]) => (texte = m.join(', '));
const basculer = (idee: string) => ecrire(morceaux.includes(idee) ? morceaux.filter((m) => m !== idee) : [...morceaux, idee]);
</script>

<Dialog heading="Décris ton style" width="atelier" bind:element={dialog} aria-label="Décris ton style">
  <div class="grid gap-cartes">
    <p class="text-sm text-fg-muted">Ce style vaut pour tous les personnages du film. L’IA leur donne ensuite un nom, un rôle et un caractère.{#if remplace}{' '}Ta description remplacera le style « {remplace} ».{/if}</p>
    <div class="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-sections">
      <div class="grid content-start gap-cartes">
        <label class={label}>Ton style
          <textarea class="{field} text-sm font-normal" rows="8" placeholder="Ex. Des flacons de parfum humanoïdes, en verre coloré, en tenue de soirée : une séductrice, son mari jaloux et une rivale moqueuse" bind:value={texte}></textarea>
        </label>
        <div class="grid gap-1"><p class="text-xs font-semibold">Qui</p><CharacterIdeas value={morceaux[0] ?? ''} {busy} onpick={(qui) => ecrire([qui, ...morceaux.slice(1)])} /></div>
        {#each rubriques as { nom, idees } (nom)}
          <div class="grid gap-1">
            <p class="text-xs font-semibold">{nom}</p>
            <div class="flex flex-wrap gap-controle" role="group" aria-label={nom}>
              {#each idees as idee (idee)}<button type="button" class={puce} aria-pressed={morceaux.includes(idee)} disabled={!!busy} title={busy} onclick={() => basculer(idee)}>{idee}</button>{/each}
            </div>
          </div>
        {/each}
      </div>
      <div class="grid content-start gap-bloc" role="group" aria-label="Exemples complets">
        <p class="text-xs font-semibold">Pars d’un exemple, puis change ce que tu veux</p>
        <div class="grid grid-cols-3 gap-bloc">
          {#each exemples as exemple (exemple.styleId)}
            <button type="button" class="flex flex-col overflow-hidden rounded-card border border-border-strong bg-card text-left text-sm hover:border-accent disabled:cursor-not-allowed aria-pressed:border-spark aria-pressed:bg-accent-soft aria-pressed:ring-2 aria-pressed:ring-spark"
              aria-pressed={texte === exemple.texte} disabled={!!busy} title={busy} onclick={() => (texte = exemple.texte)}>
              <img src={characterStyle(exemple.styleId)?.image} alt="" class="h-56 w-full bg-sunk object-cover {exemple.vue ? 'object-top' : 'object-[50%_12%]'}" style:object-view-box={exemple.vue} />
              <span class="grid gap-2 p-3">
                {#if exemple.pourquoi}<span class="{pastille} border border-link text-link">Conseillé</span>{/if}
                {exemple.texte}
                {#if exemple.pourquoi}<span class="text-xs text-link">{exemple.pourquoi}</span>{/if}
              </span>
            </button>
          {/each}
        </div>
      </div>
    </div>
    <div class={dialogActions}>
      <Button onclick={() => dialog?.close()}><X size={16} aria-hidden="true" />Annuler</Button>
      <Button variant="primary" disabled={!!busy || !texte.trim()} title={busy || (texte.trim() ? undefined : 'Décris ton style ou choisis un exemple')}
        onclick={() => { onutiliser(texte.trim()); dialog?.close(); }}><Check size={18} aria-hidden="true" />Utiliser ma description</Button>
    </div>
  </div>
</Dialog>
