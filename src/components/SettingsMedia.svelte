<script lang="ts">
import Clapperboard from '@lucide/svelte/icons/clapperboard';
import KeyRound from '@lucide/svelte/icons/key-round';
import MonitorPlay from '@lucide/svelte/icons/monitor-play';
import { prixDollars } from '@/lib/bilan';
import type { DefinitionWan } from '@/lib/platform/contrat';
import { cleHiggsfield } from '@/lib/remedy';
import {
  saveSettings as changed,
  definitionsWan,
  type MoteurVideo,
  moteursVideo,
  scenesLongues,
  settings,
  tarifsSeconde,
} from '@/lib/settings.svelte';
import { estHiggsfield, siteName } from '@/lib/tabs';
import CarteChoix from './CarteChoix.svelte';
import Enregistre from './Enregistre.svelte';
import MarqueIA from './MarqueIA.svelte';
import { card, hint } from './ui';
import Button from './ui/Button.svelte';
import Notice from './ui/Notice.svelte';

const { wan, magi } = tarifsSeconde;
const cartes: Record<MoteurVideo, { conseil: string; resume: string; lignes: [string, string][] }> = {
  grok: {
    conseil: 'Sans frais en plus',
    resume: 'Anime l’image de chaque scène, avec les voix en français.',
    lignes: [
      ['Compte nécessaire', 'Un abonnement Grok'],
      ['Coût', 'Compris dans ton abonnement, dans la limite de son quota'],
    ],
  },
  wan: {
    conseil: 'Payant à la seconde',
    resume: 'Enchaîne plusieurs plans dans une même vidéo, avec le son.',
    lignes: [
      ['Compte nécessaire', 'Higgsfield, avec du crédit'],
      [
        'Coût',
        `Environ ${prixDollars(wan['720p'])} la seconde, ou ${prixDollars(wan['480p'])} pour un essai. Le prix s’affiche avant chaque lancement`,
      ],
    ],
  },
  magi: {
    conseil: 'Payant à la seconde',
    resume: 'Enchaîne plusieurs plans dans une même vidéo, avec le son.',
    lignes: [
      ['Compte nécessaire', '! Higgsfield Enterprise, sinon ça ne marchera pas'],
      ['Coût', `Environ ${prixDollars(magi)} la seconde. Le prix s’affiche avant chaque lancement`],
    ],
  },
};
const minute = (p: DefinitionWan) => `Environ ${prixDollars(wan[p] * 60)} pour une minute de vidéo`;
const definitions: Record<DefinitionWan, { conseil: string; recommande?: boolean; resume: string; lignes: [string, string][] }> = {
  '720p': {
    conseil: 'Pour publier',
    recommande: true,
    resume: 'Image nette. ClipClap l’agrandit en 1080p dans ton film.',
    lignes: [['Coût', minute('720p')]],
  },
  '480p': {
    conseil: 'Pour les essais',
    resume: 'Image moins nette. Repasse en 720p pour la vidéo à publier.',
    lignes: [['Coût', `${minute('480p')}, deux fois moins cher`]],
  },
};
</script>

<section class="{card} grid gap-bloc" aria-labelledby="tRun">
  <div class="flex items-baseline gap-3">
    <h2 id="tRun" class="flex items-center gap-2 text-lg font-semibold"><Clapperboard size={20} class="shrink-0 text-link" aria-hidden="true" />Création des vidéos</h2>
    <Enregistre section="run" />
  </div>
  <div class="grid w-fit grid-cols-3 gap-4" role="group" aria-label="Moteur des prochaines vidéos">
    {#each moteursVideo as key (key)}
      <CarteChoix titre={siteName(key)} {...cartes[key]} choisi={settings.moteurVideo === key} onclick={() => {
        settings.moteurVideo = key;
        changed('run');
      }}>
        {#snippet marque()}<MarqueIA site={key} />{/snippet}
      </CarteChoix>
    {/each}
  </div>
  {#if settings.moteurVideo === 'magi'}
    <Notice tone="warning" title="Magi 2 demande un compte Higgsfield Enterprise">
      <p>Si ton compte n’est pas Enterprise, Higgsfield refusera tes vidéos. Choisis plutôt Happy Wan.</p>
    </Notice>
  {/if}
  <div class="flex items-center gap-cartes">
    <p class="{hint} max-w-[70ch]" aria-live="polite">Ce choix vaut pour les prochaines vidéos. Une vidéo déjà demandée garde son moteur.
      {#if scenesLongues()}Tes prochains scénarios auront moins de scènes, plus longues. Ceux déjà commencés ne changent pas.{/if}</p>
    {#if estHiggsfield(settings.moteurVideo)}<Button size="sm" onclick={() => cleHiggsfield()}><KeyRound size={16} aria-hidden="true" />Voir ma clé Higgsfield</Button>{/if}
  </div>
</section>

{#if settings.moteurVideo === 'wan'}
  <section class="{card} grid gap-bloc justify-self-start" aria-labelledby="tDefinition">
    <div class="flex items-baseline gap-3">
      <h2 id="tDefinition" class="flex items-center gap-2 text-lg font-semibold"><MonitorPlay size={20} class="shrink-0 text-link" aria-hidden="true" />Définition d’Happy Wan</h2>
      <Enregistre section="definition" />
    </div>
    <div class="grid w-fit grid-cols-2 gap-4" role="group" aria-labelledby="tDefinition">
      {#each definitionsWan as key (key)}
        <CarteChoix titre={key} {...definitions[key]} choisi={settings.definitionWan === key} onclick={() => {
          settings.definitionWan = key;
          changed('definition');
        }} />
      {/each}
    </div>
  </section>
{/if}
