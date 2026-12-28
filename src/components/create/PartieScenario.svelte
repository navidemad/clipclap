<script lang="ts">
import type { Snippet } from 'svelte';
import { cap, repliquesDites } from '@/lib/parse';
import type { Partie } from '@/lib/partiesScenario';
import { renderMd } from '@/lib/text';
import Replique from '../Replique.svelte';

// Une partie du scénario en cours d’écriture : ses titres, son texte, et dans une consigne vidéo ce qui se dit.
let { partie, action }: { partie: Partie; action?: Snippet } = $props();
const lignesDe = (texte: string) =>
  texte.split('\n').reduce<{ dite?: { qui: string; text: string }; texte: string }[]>((lignes, ligne) => {
    const [dite] = repliquesDites(ligne);
    const avant = lignes.at(-1);
    if (dite) lignes.push({ dite, texte: '' });
    else if (avant && !avant.dite) avant.texte += `\n${ligne}`;
    else if (ligne.trim()) lignes.push({ texte: ligne });
    return lignes;
  }, []);
</script>

<article class="grid max-w-[80ch] gap-4">
  <div class="flex items-center justify-between gap-bloc">
    <h3 class="min-w-0 text-lg font-semibold">{partie.titre || partie.nom}</h3>
    {@render action?.()}
  </div>
  {#each partie.sections as section, i (i)}
    <section class="grid min-w-0 gap-2">
      {#if section.titre}<h4 class="font-semibold">{section.titre}</h4>{/if}
      {#each section.passages as passage, k (k)}
        {#if passage.consigne}
          <div class="grid min-w-0 gap-2 border-l border-border-strong pl-3 text-fg-muted">
            {#each lignesDe(passage.texte) as ligne, l (l)}
              {#if ligne.dite}<div class="text-fg"><Replique nom={cap(ligne.dite.qui)} texte={ligne.dite.text} /></div>
              {:else}<p class="whitespace-pre-wrap">{ligne.texte.trim()}</p>{/if}
            {/each}
          </div>
        {:else}
          <div class="grid gap-2">{@html renderMd(passage.texte)}</div>
        {/if}
      {/each}
    </section>
  {:else}
    <p class="text-fg-muted">Le texte arrive…</p>
  {/each}
</article>
