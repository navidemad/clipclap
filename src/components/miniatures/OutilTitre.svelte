<script lang="ts">
import type { Snippet } from 'svelte';
import type { Atelier } from '@/lib/atelier.svelte';
import { card } from '../ui';
import Button from '../ui/Button.svelte';
import FileButton from '../ui/FileButton.svelte';
import Calques from './Calques.svelte';
import Comparer from './Comparer.svelte';
import Numerotation from './Numerotation.svelte';
import Plateau from './Plateau.svelte';
import Versions from './Versions.svelte';
import type { Version, Vue } from './versions';

// Le titre posé par ClipClap sur une image choisie : studio libre, ou « Sans ChatGPT » dans un film. Une version par style.
let {
  atelier,
  vue = $bindable(),
  exemple,
  legende = '',
  voisins = [],
  fige = false,
  suite = false,
  colonne,
  images,
  actions,
}: {
  atelier: Atelier;
  vue: Vue;
  /** Fond montré tant qu’aucune image n’est choisie. */
  exemple?: string;
  legende?: string;
  voisins?: string[];
  fige?: boolean;
  suite?: boolean;
  /** Sous les versions, dans la colonne de gauche. */
  colonne?: Snippet;
  /** Autres images possibles, en tête des réglages. */
  images?: Snippet;
  actions?: Snippet;
} = $props();
let fond = $state('');
let probleme = $state('');
$effect(() => {
  if (!atelier.image) return;
  const url = URL.createObjectURL(atelier.image);
  fond = url;
  return () => {
    URL.revokeObjectURL(url);
    fond = '';
  };
});
// Un titre provisoire garde les styles comparables avant la première lettre.
const versions = $derived<Version[]>(
  atelier.versions.map(({ cle, nom, cover }) => ({
    cle,
    nom,
    etat: cover.overlay ? 'Calque ChatGPT' : undefined,
    fond: fond || exemple,
    titre: cover.title.trim() ? cover : { ...cover, title: 'Ton titre' },
  })),
);
const version = $derived(versions.find((v) => v.cle === atelier.choisie) ?? versions[0]);
const attente = $derived(atelier.invalide || (atelier.image ? undefined : 'Choisis d’abord une image.'));
function retenir(cle: string) {
  atelier.choisir(cle);
  vue = 'tiktok';
}
</script>

<div class="grid h-full min-h-0 {vue === 'comparer' ? 'grid-cols-[minmax(0,1fr)_var(--panneau-etroit)]' : 'grid-cols-[var(--panneau-fixe)_minmax(0,1fr)_var(--panneau-etroit)]'} grid-rows-[minmax(0,1fr)] gap-cartes">
  {#if vue === 'comparer'}
    <Comparer {versions} choisie={atelier.choisie} action="Retenir" onchoisir={retenir} />
  {:else}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex (défilement clavier) -->
    <div class="grid min-h-0 content-start gap-sections overflow-y-auto p-1" role="region" aria-label="Versions de la miniature" tabindex="0">
      <Versions {versions} choisie={atelier.choisie} onchoisir={(cle) => atelier.choisir(cle)} />
      {@render colonne?.()}
    </div>
    <Plateau {version} {vue} {legende} {voisins} onfichier={(f) => atelier.choisirImage(f)} onerreur={(t) => (probleme = t)}>
      <p class="text-sm text-fg-muted">{atelier.image ? 'PNG · 1 080 × 1 920' : 'Fond d’exemple. Choisis ton image, ou dépose-la ici.'}</p>
      <FileButton size="sm" class="justify-self-start" accept="image/png,image/jpeg,image/webp" onpick={(f) => atelier.choisirImage(f)}>{atelier.image ? 'Changer l’image' : 'Choisir une image'}</FileButton>
      {#if atelier.cover.overlay}
        <Button size="sm" class="justify-self-start" disabled={!!atelier.invalide || atelier.occupe} title={atelier.invalide || 'PNG transparent · 1 080 × 1 920'} onclick={() => atelier.exporter(true)}>Exporter le calque en PNG</Button>
      {/if}
      {@render actions?.()}
    </Plateau>
  {/if}
  <form class="{card} grid min-h-0 grid-rows-[minmax(0,1fr)_auto] gap-bloc" aria-label="Réglages de la miniature" oninput={() => atelier.changer()} onsubmit={(e) => { e.preventDefault(); void atelier.exporter(); }}>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex (défilement clavier) -->
    <div class="-mx-2 grid min-h-0 content-start gap-sections overflow-y-auto px-2 pb-1" role="region" aria-label="Réglages" tabindex="0">
      {@render images?.()}
      <Numerotation {atelier} {fige} {suite} />
      <Calques {atelier} />
    </div>
    <div class="grid gap-2 border-t border-border-subtle pt-bloc">
      <div class="grid gap-1 empty:hidden" aria-live="polite">
        {#if atelier.erreur || probleme}<p class="text-sm text-danger" role="alert">{atelier.erreur || probleme}</p>
        {:else if atelier.cover.title.trim() && atelier.invalide}<p class="text-sm text-warning">{atelier.invalide}</p>
        {:else if atelier.message}<p class="text-sm text-success">{atelier.message}</p>{/if}
      </div>
      <Button type="submit" variant="primary" class="w-full" disabled={!!attente || atelier.occupe} title={attente ?? (atelier.occupe ? 'Enregistrement en cours' : undefined)}>Exporter en PNG</Button>
      <p class="text-xs text-fg-muted">{attente ?? 'Sur cet ordinateur, sans demande à une IA.'}</p>
    </div>
  </form>
</div>
