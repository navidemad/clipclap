<script lang="ts">
import FolderOpen from '@lucide/svelte/icons/folder-open';
import WandSparkles from '@lucide/svelte/icons/wand-sparkles';
import type { ComponentProps } from 'svelte';
import { type Ligne, lienVideo, vuesEn } from '@/lib/radar';
import Button from '../ui/Button.svelte';
import type { ActionsRadar } from './actions';

// Une vidéo déjà prise rouvre son projet : adapter deux fois la même créerait un second brouillon.
let {
  ligne,
  actions,
  libelle = 'Adapter cette vidéo',
  variant = 'primary',
}: { ligne: Ligne; actions: ActionsRadar; libelle?: string; variant?: ComponentProps<typeof Button>['variant'] } = $props();
const projet = $derived(actions.projets.get(ligne.video));
// Le nom commence par le libellé visible, puis dit de quelle vidéo il s'agit : quarante « Adapter » ne se distinguent pas.
const nom = (mot: string) => `${mot}, @${ligne.auteur}, ${vuesEn(ligne)}`;
</script>

{#if projet}
  {const mot = $derived(projet.startsWith('pkg:') ? 'Ouvrir le projet' : 'Reprendre')}
  <Button size="sm" variant="secondary" aria-label={nom(mot)} title={mot === 'Reprendre' ? 'Tu as commencé cette vidéo sans finir le scénario.' : undefined} onclick={() => actions.onouvrir(projet)}><FolderOpen size={16} aria-hidden="true" />{mot}</Button>
{:else}
  <Button size="sm" {variant} aria-label={nom(libelle)} disabled={actions.occupe} title={actions.occupe ? 'Attends la fin de l’opération en cours.' : undefined} onclick={() => actions.onadapter(lienVideo(ligne))}><WandSparkles size={16} aria-hidden="true" />{libelle}</Button>
{/if}
