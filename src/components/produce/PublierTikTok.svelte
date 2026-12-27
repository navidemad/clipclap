<script lang="ts">
import { toast } from '@/lib/feedback.svelte';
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

// À droite du MP4 : ce qu’il reste à régler et à coller dans TikTok. ClipClap ne publie rien.
let {
  principal = false,
  onprofil,
}: { /** Envoyer le film est l’action principale de l’écran */ principal?: boolean; onprofil?: () => void } = $props();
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

<section aria-labelledby="tPublier" class="{card} grid gap-cartes">
  <div class="flex flex-wrap items-center gap-bloc">
    <h2 id="tPublier" class="min-w-0 flex-1 text-lg font-semibold">Publier sur TikTok</h2>
    {#if projet}<EnvoiTelephone {projet} avant={enregistrer} {principal} />{/if}
  </div>
  <div class="grid grid-cols-2 items-start gap-sections">
    <div class="grid min-w-0 gap-3">
      {#if enCours}
        <Notice tone="info" title="{ia} écrit la description">
          <p>Tu peux continuer dans ClipClap, le texte t’attendra ici.</p>
          {#snippet aside()}<Button size="sm" onclick={() => production.arreterPublication()}>Arrêter</Button>{/snippet}
          {#snippet extra()}<p class="text-xs tabular-nums">{elapsed(enCours.depuis, now)}</p>{/snippet}
        </Notice>
      {:else}
        {#if erreur}<p role="alert" class="text-sm text-danger">{erreur}</p>{/if}
        <label class={label}>Description
          <textarea class={field} rows="4" maxlength="2000" readonly={production.running} placeholder="Écris-la ou demande-la à {ia}." value={saisie.description}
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
            {#if texte}<Button size="sm" onclick={copier}>Copier la description et les hashtags</Button>{/if}
            <Button size="sm" variant={texte ? 'ghost' : 'secondary'} disabled={!!occupe} title={occupe}
              onclick={() => { if (texte && (publication?.modifie || !publication)) confirmer = true; else void ecrire(); }}>{texte ? 'Réécrire' : `Écrire avec ${ia}`}</Button>
          {/if}
        </div>
        {#if !texte}<p class={hint}>{ia} reçoit le texte des scènes et, si tu as cherché des séries dans le Radar, les hashtags communs à plusieurs chaînes. Cette demande compte dans ton abonnement.</p>{/if}
      {/if}
    </div>
    <dl class="grid min-w-0 gap-cartes text-sm">
      <div class="grid gap-1">
        <dt class="font-semibold">Musique</dt>
        <dd><MusicLibrary compact /></dd>
      </div>
      <div class="flex items-start gap-3 border-t border-border-subtle pt-3">
        {#if miniature}<img src={miniature} alt="Miniature du film" class="aspect-[9/16] w-20 shrink-0 rounded-md object-cover" />{/if}
        <div class="grid justify-items-start gap-1">
          <dt class="font-semibold">Couverture</dt>
          <dd class={hint}>{miniature ? 'Ta miniature part avec le film vers ton téléphone. Elle est aussi dans le dossier du film.' : 'Choisis dans TikTok une image où l’on voit le personnage principal.'}</dd>
          {#if onprofil}<dd><Button size="sm" onclick={onprofil}>Voir sur ton profil</Button></dd>{/if}
        </div>
      </div>
      <div class="grid gap-1 border-t border-border-subtle pt-3">
        <dt class="font-semibold">Contenu généré par l’IA : à activer</dt>
        <dd class={hint}>Dans « Plus d’options », avant de publier. TikTok indique que ce réglage ne réduit pas la diffusion.</dd>
      </div>
    </dl>
  </div>
</section>
