<script lang="ts">
import Columns2 from '@lucide/svelte/icons/columns-2';
import Copy from '@lucide/svelte/icons/copy';
import Download from '@lucide/svelte/icons/download';
import ExternalLink from '@lucide/svelte/icons/external-link';
import FileUp from '@lucide/svelte/icons/file-up';
import Images from '@lucide/svelte/icons/images';
import RefreshCw from '@lucide/svelte/icons/refresh-cw';
import Sparkles from '@lucide/svelte/icons/sparkles';
import WandSparkles from '@lucide/svelte/icons/wand-sparkles';
import type { Snippet } from 'svelte';
import { codeTache } from '@/lib/erreurs';
import { prixEnviron } from '@/lib/estimation';
import { toast } from '@/lib/feedback.svelte';
import { modKey } from '@/lib/platform';
import { type Job, production } from '@/lib/production.svelte';
import { discardLabel, remedies } from '@/lib/refs';
import { applyRemedy } from '@/lib/remedy';
import { cardState, STATES, stateWord } from '@/lib/states';
import { estHiggsfield, serviceMessage } from '@/lib/tabs';
import { sentenceStart } from '@/lib/text';
import Correction from './Correction.svelte';
import DiscardDialog from './DiscardDialog.svelte';
import GenerationDialog from './GenerationDialog.svelte';
import { field, lienIcone } from './ui';
import ActionMenu from './ui/ActionMenu.svelte';
import Button from './ui/Button.svelte';
import StatusBadge from './ui/StatusBadge.svelte';

// La règle des écrans (DESIGN.md, « Actions d’un visuel ») : petite vignette, tout dans « … » ; grand visuel, tout en boutons.
// `fiche` : l’image et la vidéo de l’inspecteur de scène. « Refaire » et « Corriger » restent visibles, le menu regroupe le reste.
// `menu` : sous une vignette de galerie, « … » porte tout, y compris la correction. `children` est alors sa légende.
// `boutons` : à côté d’un grand visuel, chaque action est visible et rien n’est caché. `children` est son titre, sur la ligne de l’état.
// `carte` : la même chose sous une planche, en mots courts pour tenir sur deux colonnes.
// `relancer` : faux quand l’écran porte lui-même la commande qui lance la génération (studio de miniatures).
// `onrefaire` : l’écran demande d’abord ce qui doit changer. « Corriger avec l’IA » est alors l’un de ces choix.
// `onpanneau` ouvre la comparaison et les prises à la place de la fiche. `reperes` : faux quand le même visuel est déjà sur la page.
let {
  job,
  awaitingResult,
  forme = 'fiche',
  reperes = true,
  relancer = true,
  onrefaire,
  onpanneau,
  children,
}: {
  job: Job;
  awaitingResult: boolean;
  forme?: 'fiche' | 'menu' | 'boutons' | 'carte';
  reperes?: boolean;
  relancer?: boolean;
  onrefaire?: () => void;
  onpanneau?: (vue: 'prises' | 'variante', job: Job) => void;
  children?: Snippet;
} = $props();
const uid = $props.id();
const visibles = $derived(forme === 'boutons' || forme === 'carte');
let discard = $state<DiscardDialog>();
const ready = $derived(!!production.ready[job.out]);
const s = $derived(production.st(job));
const key = $derived(cardState(ready, production.suivi(job) ? 'run' : s.st, s.pendingResult, s.collectionFailed));
const position = $derived(production.lot?.ids.indexOf(job.id) ?? -1);
const generating = $derived(`${production.service(job)} génère`);
const item =
  'flex items-center gap-2 rounded-sm px-3 py-2 text-left text-xs hover:bg-card-hover focus-within:bg-card-hover disabled:text-disabled-fg';
const busy = $derived(
  production.progress.montage
    ? 'Attends la fin de la préparation du montage.'
    : production.running
      ? 'Une production est en cours : attends la fin, ou clique sur Arrêter'
      : undefined,
);
const blocked = $derived(production.blockedJob(job));
const fixes = $derived(
  s.st === 'err' ? remedies(codeTache(s), production.service(job), s.pendingResult, production.conn[production.site(job)] === 'ok') : [],
);
const prises = $derived(production.takesFor(job.out).length);
const actionLabel = $derived(
  ready ? (onrefaire ? `Refaire la ${job.kind === 'video' ? 'vidéo' : 'image'}` : 'Refaire') : s.st === 'err' ? 'Réessayer' : 'Générer',
);
const collect = $derived(s.request && fixes.find((r) => r.action === 'collect'));
const others = $derived(fixes.filter((r) => r.action !== 'collect' && r.action !== 'retry'));
// Une demande déjà partie : en refaire une coûte une génération de plus, le bouton le dit
const late = $derived(production.awaitingResult(job));
const what = $derived(job.kind === 'video' ? 'vidéo' : 'image');
// Presse-papiers indisponible : le texte s'affiche ici, sélectionné, au lieu d'un message qui disparaît
let manualCopy = $state(false);
let promptBox = $state<HTMLTextAreaElement>();
$effect(() => {
  if (manualCopy) promptBox?.select();
});
let picker: HTMLInputElement;
let confirmation = $state<GenerationDialog>();
let correction = $state<Correction>();
const corrigeable = $derived(ready && job.group === 'scene' && !!job.prompt && !busy && !awaitingResult && !late);
// Une vignette de galerie n’a pas de bouton visible : sa relance est la dernière ligne du menu.
const relance = $derived(relancer && forme !== 'menu' && !collect && !blocked && !late);
const copy = async () => {
  try {
    await navigator.clipboard.writeText(job.prompt);
    manualCopy = false;
    toast('Consigne copiée');
  } catch {
    manualCopy = true;
  }
};
interface Action {
  nom: string;
  /** Libellé d’une carte étroite. Le nom complet reste lu par un lecteur d’écran. */
  court?: string;
  /** Seconde ligne : ce que le clic coûte. */
  cout?: string;
  icone?: typeof Copy;
  danger?: boolean;
  dialogue?: boolean;
  id?: string;
  /** Raison affichée quand l’action attend la fin d’un travail. */
  attente?: boolean | string;
  run: () => void;
}
// Un seul inventaire pour le menu et les boutons : une action ne peut pas manquer d’un côté.
const actions = $derived.by(() => {
  const liste: Action[] = others.map((r) => ({
    nom: r.label,
    icone: ExternalLink,
    run: () => applyRemedy(job, r),
  }));
  const image = ready && job.kind === 'image';
  if (collect && image) liste.push({ nom: 'Télécharger le fichier précédent', attente: true, run: () => production.downloadImage(job.id) });
  if (late && blocked && production.imagesReady && !production.state.imagesApproved && !production.propositions.length)
    liste.push({
      nom: 'Valider les images',
      attente: true,
      run: () => document.querySelector<HTMLDialogElement>('#imageReview')?.showModal(),
    });
  if (late && !s.collectionFailed && (ready || blocked))
    liste.push({ nom: discardLabel(job.kind), danger: true, dialogue: true, attente: true, run: () => discard?.open() });
  if (image && !collect) {
    liste.push({ nom: 'Télécharger', court: 'Télécharger', icone: Download, attente: true, run: () => production.downloadImage(job.id) });
    if (onpanneau && job.group === 'scene')
      liste.push({ nom: 'Comparer une variante', icone: Columns2, attente: true, run: () => onpanneau('variante', job) });
  }
  if (onpanneau && prises)
    liste.push({
      nom: `Voir les prises (${prises + Number(ready)})`,
      court: `Prises (${prises + Number(ready)})`,
      icone: Images,
      id: reperes ? `prises-${job.out}` : undefined,
      attente: awaitingResult ? 'Récupère la demande en attente pour voir les prises.' : true,
      run: () => onpanneau('prises', job),
    });
  if (forme === 'menu' && corrigeable)
    liste.push({ nom: 'Corriger avec l’IA', icone: Sparkles, dialogue: true, run: () => correction?.open() });
  // Une vidéo Happy Wan suit sa « Consigne vidéo », qui a son propre bouton de copie. La consigne du scénario tromperait.
  if (!production.suitPromptMagi(job)) liste.push({ nom: 'Copier la consigne', court: 'Copier', icone: Copy, run: copy });
  liste.push({
    nom: ready ? 'Remplacer par un fichier' : 'Ajouter un fichier',
    court: ready ? 'Remplacer' : 'Ajouter',
    icone: FileUp,
    run: () => picker.click(),
  });
  // En dernier : le menu donne le focus à sa première ligne, qui ne doit pas être celle qui consomme une génération.
  if (!blocked && (late || collect || (forme === 'menu' && ready)))
    liste.push({
      nom: `Demander une nouvelle ${what}`,
      court: `Nouvelle ${what}`,
      cout: 'Compte pour une génération de plus.',
      icone: RefreshCw,
      attente: true,
      run: () => confirmation?.open(),
    });
  return liste;
});
const inactive = (a: Action) => typeof a.attente === 'string' || (!!a.attente && production.running);
const raison = (a: Action) => (typeof a.attente === 'string' ? a.attente : a.attente ? busy : undefined);
</script>

{#snippet etat()}
  <StatusBadge status={STATES[key].status} label={key === 'run' ? generating : key==='todo' && position>=0 ? 'En attente · '+(position+1) : stateWord(key)} />
{/snippet}
{#snippet corps(a: Action)}
  {const Icone = $derived(a.icone)}
  {#if Icone}<Icone size={16} class="shrink-0" aria-hidden="true" />{/if}
  <span>{(forme === 'carte' && a.court) || a.nom}{#if a.cout && !visibles}<br/>{a.cout}{/if}</span>
{/snippet}
{#snippet principale()}
  <Button size="sm" align={visibles ? 'start' : 'center'} aria-describedby={production.running?undefined:busy?`busy-${uid}`:`cost-${uid}`} disabled={production.running} id={reperes ? `action-${job.id}` : undefined} aria-label="{actionLabel} · {job.label}" title={busy} onclick={() => ready ? (onrefaire ? onrefaire() : confirmation?.open()) : production.runOne(job.id)}>{#if actionLabel === 'Générer'}<WandSparkles size={16} class="shrink-0" aria-hidden="true" />{:else}<RefreshCw size={16} class="shrink-0" aria-hidden="true" />{/if}{actionLabel}</Button>
{/snippet}
{#snippet corriger()}
  {#if corrigeable && !onrefaire}
    {#key job}
      <Correction bind:this={correction} bouton={forme !== 'menu'} {job} onrefaire={() => confirmation?.open()} />
    {/key}
  {/if}
{/snippet}

{#if visibles && children}
  <div class="flex items-start justify-between gap-2">{@render children()}{@render etat()}</div>
{:else if visibles}
  {@render etat()}
{:else}
  <div class="flex flex-wrap items-center justify-between gap-1">
    {#if forme === 'menu'}{@render children?.()}{/if}
    {#if forme !== 'menu' || key !== 'ready'}{@render etat()}{/if}
    <ActionMenu label={job.label} triggerId={reperes ? `menu-${job.id}` : undefined}>
      {#each actions as a (a.nom)}
        <button type="button" role="menuitem" tabindex="-1" class="{item} {a.danger ? 'text-danger' : ''}" aria-haspopup={a.dialogue ? 'dialog' : undefined}
          disabled={inactive(a)} title={raison(a)} onclick={a.run}>{@render corps(a)}</button>
      {/each}
    </ActionMenu>
  </div>
{/if}
<input type="file" hidden bind:this={picker} id={reperes ? `media-${job.id}` : undefined}
  accept={job.kind === 'video' ? 'video/*' : 'image/*'}
  onchange={(e) => {
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = '';
    if (file) production.proposerFichier(job, file);
  }}
/>
{#if late}<DiscardDialog bind:this={discard} {job}/>{/if}
{#if key === 'ready' && s.manual}<span class="text-xs text-fg-muted">ajoutée à la main</span>{/if}
{#if (key === 'err' || late || key === 'blocked') && s.err}<p class="text-xs {late?'text-warning':'text-danger'}">{codeTache(s) === 'connexion' && production.conn[production.site(job)] === 'ok' && !late ? 'Compte vérifié. Réessaie cette tâche.' : serviceMessage(s.err)}</p>{/if}
{#if blocked && !production.running && !awaitingResult}<p class="text-xs text-fg-muted">{blocked}</p>{/if}
{#if late && s.request && !busy}
  <a class="{lienIcone} text-xs text-link underline" href="#recover-{job.id}">Voir la demande en attente</a>
{/if}
{#if relance}
  {#if busy && !production.running}<p class="sr-only" id="busy-{uid}">{busy}</p>{/if}
  {#if !visibles}<div class="flex">{@render principale()}</div>{/if}
{/if}
{#if visibles}
  <div class="grid {forme === 'carte' ? 'grid-cols-2' : 'grid-cols-[repeat(auto-fit,minmax(200px,1fr))]'} gap-controle [&>button]:w-full">
    {#if relance}{@render principale()}{/if}
    {@render corriger()}
    {#each actions as a (a.nom)}
      <!-- Dans une carte étroite, une action sans mot court prend toute la ligne. -->
      <div class={forme === 'carte' && !a.court ? 'col-span-2' : 'min-w-0'}>
        <Button size="sm" align="start" fullWidth id={a.id} variant={a.danger ? 'danger-ghost' : 'secondary'} aria-label={a.nom === 'Télécharger' || forme === 'carte' ? `${a.nom} · ${job.label}` : undefined}
          aria-haspopup={a.dialogue ? 'dialog' : undefined} disabled={inactive(a)} title={raison(a)} onclick={a.run}>{@render corps(a)}</Button>
      </div>
    {/each}
  </div>
  {#each actions.filter((a) => a.cout) as a (a.nom)}<p class="text-xs text-fg-muted">{a.nom} compte pour une génération de plus.</p>{/each}
{/if}
{#if relance && !production.running}<p class="text-xs text-fg-muted" id="cost-{uid}">{visibles ? `${actionLabel} · ` : ''}{estHiggsfield(production.site(job)) ? `${sentenceStart(prixEnviron(job.duration ?? 0)) || 'Payant'} avec ${production.service(job)}` : `1 génération sur ${production.service(job)}`}</p>{/if}
{#key job}
  <GenerationDialog bind:this={confirmation} label={job.label} video={job.kind === 'video'} pending={!!late} {ready} suite={production.suites(job)}
    onconfirm={() => production.runOne(job.id)} />
{/key}
{#if manualCopy}
  <div class="grid gap-2" role="alert">
    <label class="text-xs text-danger" for="prompt-{uid}">Copie automatique impossible. Copie le texte sélectionné avec {modKey()} + C.</label>
    <textarea id="prompt-{uid}" bind:this={promptBox} readonly rows="4" class="{field} text-sm" value={job.prompt}></textarea>
    <Button variant="ghost" size="sm" onclick={() => (manualCopy = false)}>Masquer le texte</Button>
  </div>
{/if}
{#if !visibles}{@render corriger()}{/if}
