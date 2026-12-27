<script lang="ts">
import type { Conseil } from '@/lib/recommandation';
import CharacterIdeas from '../CharacterIdeas.svelte';
import { dialogActions, field, label, pastille, puce } from '../ui';
import Button from '../ui/Button.svelte';
import Dialog from '../ui/Dialog.svelte';

// Description libre d’un personnage. Un seul champ fait foi : les exemples le remplissent, les idées le complètent.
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
const modeles = [
  'Un flacon de parfum humanoïde, en verre ambré, en costume de soirée, séducteur et menteur',
  'Un brocoli humanoïde, feuillage frisé, en blouse d’infirmier, doux mais têtu',
  'Une cafetière italienne humanoïde, en métal brossé, en tablier de cuisine, autoritaire et drôle',
];
const exemples = $derived(conseil ? [conseil.description, ...modeles.slice(0, 2)] : modeles);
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

<Dialog heading="Décris ton personnage" width="comparison" bind:element={dialog} aria-label="Décris ton personnage">
  <div class="grid gap-cartes">
    {#if remplace}<p class="text-sm text-fg-muted">Ta description remplacera le style « {remplace} ».</p>{/if}
    <div class="grid grid-cols-2 gap-sections">
      <div class="grid content-start gap-bloc">
        <label class={label}>Ton personnage
          <textarea class="{field} text-sm font-normal" rows="5" placeholder="Ex. Un flacon de parfum humanoïde, en verre ambré, en costume de soirée, séducteur et menteur" bind:value={texte}></textarea>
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
        {#each exemples as exemple (exemple)}
          <button type="button" class="grid justify-items-start gap-2 rounded-card border border-border-strong bg-card p-4 text-left text-sm hover:border-accent aria-pressed:border-spark aria-pressed:ring-2 aria-pressed:ring-spark" aria-pressed={texte === exemple} disabled={!!busy} title={busy} onclick={() => (texte = exemple)}>
            {#if exemple === conseil?.description}<span class="{pastille} border border-link text-link">Conseillé</span>{/if}
            {exemple}
            {#if exemple === conseil?.description}<span class="text-xs text-link">{conseil.pourquoi}</span>{/if}
          </button>
        {/each}
      </div>
    </div>
    <div class={dialogActions}>
      <Button onclick={() => dialog?.close()}>Annuler</Button>
      <Button variant="primary" disabled={!!busy || !texte.trim()} title={busy || (texte.trim() ? undefined : 'Décris ton personnage ou choisis un exemple')}
        onclick={() => { onutiliser(texte.trim()); dialog?.close(); }}>Utiliser ma description</Button>
    </div>
  </div>
</Dialog>
