<script lang="ts">
import { draft } from '@/lib/draft.svelte';
import { reportIssue } from '@/lib/feedback.svelte';
import { card, field, sectionHead } from '../ui';
import Switch from '../ui/Switch.svelte';
import BibleSerie from './BibleSerie.svelte';
import FaconDeFaire from './FaconDeFaire.svelte';
import NouveauxPersonnages from './NouveauxPersonnages.svelte';
import RetoursTikTok from './RetoursTikTok.svelte';

// L’idée de départ, ou la suite d’une série avec sa bible et ses références.
let { chat }: { chat: boolean } = $props();
const D = $derived(draft.d);
const dis = $derived(draft.busy);
const verrou = $derived(chat || dis);
const save = () => draft.save().catch(() => reportIssue('Brouillon non enregistré. Vérifie l’espace libre et réessaie.'));
const exemples = [
  { titre: 'Un secret de famille', texte: 'Une patineuse cache à sa sœur qu’elle a vendu leurs patins pour payer le loyer.' },
  { titre: 'Une jalousie au travail', texte: 'Un boulanger découvre que son apprenti vend ses recettes à la boulangerie d’en face.' },
  { titre: 'Un quiproquo', texte: 'Un livreur ouvre un colis par erreur et y trouve une demande en mariage qui lui est adressée.' },
];
</script>

<div class="grid items-start gap-cartes {D.bible ? 'grid-cols-[minmax(0,1fr)_var(--panneau-large)]' : 'max-w-[1040px] grid-cols-1'}">
  <div class="grid gap-cartes">
  <section class="{card} grid gap-bloc">
    <label for="sourcePanel" class="text-lg font-semibold">{D.bible ? 'Ce qui arrive dans cet épisode' : 'Ton idée de film'}</label>
    <textarea id="sourcePanel" class={field} rows="6" readonly={verrou} bind:value={draft.d.idea}
      placeholder="Une patineuse cache à sa sœur qu’elle a vendu leurs patins pour payer le loyer." onchange={save}></textarea>
  </section>
  {#if D.bible}<NouveauxPersonnages bind:personnages={draft.d.nouveaux} double={draft.nomEnDouble} locked={verrou} onchange={() => void save()} />{/if}
  </div>
  {#if D.bible}
    <section class="{card} grid gap-bloc" aria-label="Suite de la série">
      <BibleSerie bible={D.bible} locked={verrou} />
      {#if D.visuels?.length}
        <Switch label="Reprendre les images de la série" description="L’IA reçoit les références qui tiennent dans la demande. La dernière planche validée de chaque personnage et l’affiche sont reprises dans le film." disabled={verrou} bind:checked={draft.d.useFrames} onchange={() => void save()} />
        <div class="flex flex-wrap gap-2">
          {#each D.visuels as v (v)}
            <figure class="w-20 text-xs wrap-anywhere"><img class="h-20 w-full object-contain" src={v.data} alt="" /><figcaption>{v.affiche !== undefined ? 'Affiche de la série' : (v.nom ?? 'Dernier plan')}{#if v.absent}<span class="block text-fg-muted">Hors du dernier épisode</span>{/if}</figcaption></figure>
          {/each}
        </div>
      {/if}
      <RetoursTikTok locked={verrou} onchange={() => void save()} />
    </section>
  {:else if !verrou}
    <section class="grid gap-bloc" aria-labelledby="tExemples">
      <div class={sectionHead}><h3 id="tExemples" class="text-lg font-semibold">Trois idées qui tiennent en une phrase</h3><p class="text-sm text-fg-muted">Clique pour en partir, puis change ce que tu veux.</p></div>
      <div class="grid grid-cols-3 gap-bloc">
        {#each exemples as { titre, texte } (titre)}
          <button type="button" class="grid content-start gap-2 rounded-card border border-border-strong bg-raised p-4 text-left hover:border-accent disabled:cursor-not-allowed disabled:text-fg-muted" disabled={!!D.idea?.trim() && !exemples.some((e) => e.texte === D.idea)}
            title={D.idea?.trim() && !exemples.some((e) => e.texte === D.idea) ? 'Vide d’abord le champ : cet exemple remplacerait ton idée.' : undefined} onclick={() => { draft.d.idea = texte; void save(); }}>
            <span class="font-semibold">{titre}</span><span class="text-sm text-fg-muted">{texte}</span>
          </button>
        {/each}
      </div>
    </section>
  {/if}
  {#if !chat && D.idea?.trim()}<div class="col-span-full"><FaconDeFaire /></div>{/if}
</div>
