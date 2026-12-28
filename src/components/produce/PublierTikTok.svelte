<script lang="ts">
import Copy from '@lucide/svelte/icons/copy';
import Image from '@lucide/svelte/icons/image';
import Sparkles from '@lucide/svelte/icons/sparkles';
import type { Snippet } from 'svelte';
import { toast } from '@/lib/feedback.svelte';
import { musiques } from '@/lib/musiques.svelte';
import { modKey } from '@/lib/platform';
import { production } from '@/lib/production.svelte';
import { ecrireHashtags, lireHashtags, textePublication } from '@/lib/publication';
import { storyWriter, writerName } from '@/lib/settings.svelte';
import { elapsed } from '@/lib/text';
import MusicLibrary from '../MusicLibrary.svelte';
import { card, field, hint, label } from '../ui';
import Button from '../ui/Button.svelte';
import Notice from '../ui/Notice.svelte';
import EnvoiTelephone from './EnvoiTelephone.svelte';

// Ce qu’il reste à régler et à coller dans TikTok, puis l’envoi au téléphone à droite. ClipClap ne publie rien.
let {
  onminiature,
  film,
  children,
}: {
  onminiature?: () => void;
  /** À gauche : le MP4 à regarder */
  film?: Snippet;
  /** Sous les réglages : les fichiers du film */
  children?: Snippet;
} = $props();
const projet = $derived(production.pkg?.id);
const miniature = $derived(production.ready.mini ? production.urls.mini : undefined);
const publication = $derived(production.state.publication);
const enCours = $derived(production.ecriturePublication?.projet === projet ? production.ecriturePublication : undefined);
const erreur = $derived(production.erreurPublication?.projet === projet ? production.erreurPublication?.texte : '');
const ia = $derived(writerName(storyWriter()));
// `undefined` tant que rien n’est retouché : le champ suit alors le texte enregistré.
let description = $state<string>();
let hashtags = $state<string>();
let refus = $state('');
let confirmer = $state(false);
let copieManuelle = $state(false);
let complet = $state<HTMLTextAreaElement>();
let now = $state(Date.now());
const saisie = $derived({
  description: description ?? publication?.description ?? '',
  hashtags: hashtags === undefined ? (publication?.hashtags ?? []) : lireHashtags(hashtags),
});
const texte = $derived(textePublication(saisie));
// Ce que le téléphone recevrait maintenant : un code déjà affiché garde la version de son ouverture.
const contenu = $derived(JSON.stringify([publication && textePublication(publication), musiques.choisie(projet)?.id, miniature]));
const occupe = $derived(
  production.running
    ? 'Attends la fin de la production.'
    : production.ecriturePublication
      ? 'Attends la fin de l’écriture en cours.'
      : undefined,
);
$effect(() => {
  if (!enCours) return;
  const timer = setInterval(() => (now = Date.now()), 1000);
  return () => clearInterval(timer);
});
async function ecrire() {
  confirmer = false;
  refus = '';
  description = hashtags = undefined;
  await production.ecrirePublication();
}
// Les deux champs s’enregistrent l’un après l’autre. Rend le refus, ou un texte vide une fois tout enregistré.
let attente = Promise.resolve('');
const enregistrer = () => (attente = attente.then(garderSaisie));
async function garderSaisie() {
  if (description === undefined && hashtags === undefined) return '';
  const envoye = { description, hashtags };
  refus = await production.modifierPublication(saisie);
  if (refus) return refus;
  // L’autre champ a pu être retouché pendant l’enregistrement.
  if (description === envoye.description) description = undefined;
  if (hashtags === envoye.hashtags) hashtags = undefined;
  return '';
}
async function copier() {
  try {
    await navigator.clipboard.writeText(texte);
    copieManuelle = false;
    toast('Description et hashtags copiés. Colle-les dans TikTok.');
  } catch {
    copieManuelle = true;
    requestAnimationFrame(() => complet?.select());
  }
}
</script>

<div class="grid items-start gap-cartes {film ? 'grid-cols-[var(--lecteur)_minmax(0,1fr)_var(--panneau-etroit)]' : 'grid-cols-[minmax(0,1fr)_var(--panneau-etroit)]'}">
  {#if film}<div class="sticky top-sous-bandeau">{@render film()}</div>{/if}
  <div class="grid min-w-0 grid-cols-2 items-start gap-cartes">
    <section aria-labelledby="tPublier" class="{card} grid gap-bloc">
      <h3 id="tPublier" class="text-lg font-semibold">Description et hashtags</h3>
      {#if enCours}
        <Notice tone="info" title="{ia} écrit la description">
          <p>Tu peux continuer dans ClipClap, le texte t’attendra ici.</p>
          {#snippet aside()}<Button size="sm" onclick={() => production.arreterPublication()}>Arrêter</Button>{/snippet}
          {#snippet extra()}<p class="text-xs tabular-nums">{elapsed(enCours.depuis, now)}</p>{/snippet}
        </Notice>
      {:else}
        {#if erreur}<p role="alert" class="text-sm text-danger">{erreur}</p>{/if}
        <label class={label}>Description
          <textarea class={field} rows="5" maxlength="2000" readonly={production.running} placeholder="Écris-la ou demande-la à {ia}." value={saisie.description}
            oninput={(e) => { description = e.currentTarget.value; }} onchange={enregistrer}></textarea>
        </label>
        <label class={label}>Hashtags, cinq au plus
          <input class={field} readonly={production.running} placeholder="#histoire #animation" value={hashtags ?? ecrireHashtags(saisie.hashtags)}
            oninput={(e) => { hashtags = e.currentTarget.value; }} onchange={enregistrer} />
        </label>
        {#if refus}<p role="alert" class="text-sm text-danger">{refus}</p>{/if}
        {#if copieManuelle}
          <p role="alert" class="text-xs text-danger">Copie automatique impossible. Copie le texte sélectionné avec {modKey()} + C.</p>
          <textarea bind:this={complet} class={field} rows="5" readonly aria-label="Description et hashtags à copier" value={texte}></textarea>
        {/if}
        <div class="flex flex-wrap items-center gap-2">
          {#if confirmer}
            <Button size="sm" variant="danger" onclick={ecrire}>Remplacer mon texte</Button>
            <Button size="sm" variant="ghost" onclick={() => (confirmer = false)}>Garder mon texte</Button>
          {:else}
            {#if texte}<Button size="sm" onclick={copier}><Copy size={16} aria-hidden="true" />Copier le texte</Button>{/if}
            <Button size="sm" variant={texte ? 'ghost' : 'secondary'} disabled={!!occupe} title={occupe}
              onclick={() => { if (texte && (publication?.modifie || !publication)) confirmer = true; else void ecrire(); }}><Sparkles size={16} aria-hidden="true" />{texte ? 'Réécrire' : `Écrire avec ${ia}`}</Button>
          {/if}
        </div>
        {#if !texte}<p class={hint}>{ia} reçoit le texte des scènes et, si tu as cherché des séries dans le Radar, les hashtags communs à plusieurs chaînes. Cette demande compte dans ton abonnement.</p>{/if}
      {/if}
      <div class="flex items-start gap-3 border-t border-border-subtle pt-3 text-sm">
        {#if miniature}<img src={miniature} alt="Miniature du film" class="aspect-[9/16] w-20 shrink-0 rounded-md object-cover" />{/if}
        <div class="grid justify-items-start gap-2">
          <h4 class="font-semibold">Couverture</h4>
          <p class={hint}>{miniature ? 'Elle part avec le film vers ton téléphone.' : 'Choisis dans TikTok une image où l’on voit le personnage principal.'}</p>
          {#if onminiature}<Button size="sm" onclick={onminiature}><Image size={16} aria-hidden="true" />{miniature ? 'Modifier la miniature' : 'Créer une miniature'}</Button>{/if}
        </div>
      </div>
    </section>
    <section aria-labelledby="tMusique" class="{card} grid gap-bloc">
      <h3 id="tMusique" class="text-lg font-semibold">Musique</h3>
      <MusicLibrary />
      <div class="grid gap-1 border-t border-border-subtle pt-3 text-sm">
        <h4 class="font-semibold">Contenu généré par l’IA : à activer</h4>
        <p class={hint}>Dans « Plus d’options », avant de publier. TikTok indique que ce réglage ne réduit pas la diffusion.</p>
      </div>
    </section>
    {#if children}<div class="col-span-2 min-w-0">{@render children()}</div>{/if}
  </div>
  {#if projet}<EnvoiTelephone {projet} avant={enregistrer} {contenu} />{/if}
</div>
