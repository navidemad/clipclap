<script lang="ts">
import { toast } from '@/lib/feedback.svelte';
import { modKey } from '@/lib/platform';
import { production } from '@/lib/production.svelte';
import { ecrireHashtags, lireHashtags, textePublication } from '@/lib/publication';
import { storyWriter, writerName } from '@/lib/settings.svelte';
import { elapsed } from '@/lib/text';
import { card, field, hint, label } from '../ui';
import Button from '../ui/Button.svelte';
import Notice from '../ui/Notice.svelte';
import EnvoiTelephone from './EnvoiTelephone.svelte';

// Sous le MP4 : ce qu’il reste à régler et à coller dans TikTok. ClipClap ne publie rien.
const projet = $derived(production.pkg?.id);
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
const reglages = $derived([
  {
    nom: 'Contenu généré par l’IA',
    valeur: 'À activer',
    aide: 'Dans « Plus d’options », avant de publier. Tes images et tes voix sont créées par IA. TikTok indique que ce réglage ne réduit pas la diffusion.',
  },
  {
    nom: 'Couverture',
    valeur: production.ready.mini ? 'Ta miniature' : 'À choisir',
    aide: production.ready.mini
      ? 'Elle est dans le dossier du film, avec les images.'
      : 'Choisis une image du film où l’on voit le personnage principal.',
  },
  { nom: 'Musique', valeur: 'Facultative', aide: 'Si tu en ajoutes une, garde-la très basse pour ne pas couvrir les voix.' },
]);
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

<section aria-labelledby="tPublier" class="{card} grid gap-3">
  <div class="flex flex-wrap items-center gap-bloc">
    <div class="min-w-0 flex-1">
      <h2 id="tPublier" class="text-lg font-semibold">Publier sur TikTok</h2>
      <p class={hint}>Ajoute le MP4 dans TikTok, puis reprends ces réglages et ce texte.</p>
    </div>
    {#if projet}<EnvoiTelephone {projet} avant={enregistrer} />{/if}
  </div>
  <dl class="grid gap-2 text-sm">
    {#each reglages as { nom, valeur, aide } (nom)}
      <div class="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 rounded-control bg-input p-3">
        <dt class="font-semibold">{nom}</dt>
        <dd class="font-semibold">{valeur}</dd>
        <dd class="col-span-2 text-xs text-fg-muted">{aide}</dd>
      </div>
    {/each}
  </dl>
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
</section>
