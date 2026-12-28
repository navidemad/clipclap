<script lang="ts">
import Clapperboard from '@lucide/svelte/icons/clapperboard';
import KeyRound from '@lucide/svelte/icons/key-round';
import MonitorPlay from '@lucide/svelte/icons/monitor-play';
import { donneesGrok } from '@/lib/accounts';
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

const { wan } = tarifsSeconde;
const cartes: Record<MoteurVideo, { conseil: string; resume: string; lignes: [string, string][] }> = {
  grok: {
    conseil: 'Sans frais en plus',
    resume: `Anime l’image de chaque scène, avec les voix en français. ${donneesGrok}`,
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
        `Environ ${prixDollars(wan['720p'])} la seconde en 720p, soit ${prixDollars(wan['720p'] * 10)} pour une scène de 10 s. En 480p, ${prixDollars(wan['480p'])} la seconde. Le prix s’affiche avant chaque lancement`,
      ],
    ],
  },
};
// Un prix seul se lit comme celui d’une vidéo entière : l’exemple d’une scène lève le doute.
const cout = (p: DefinitionWan): [string, string] => [
  'Coût',
  `Environ ${prixDollars(wan[p])} la seconde : ${prixDollars(wan[p] * 10)} pour une scène de 10 s, ${prixDollars(wan[p] * 60)} pour une minute de vidéo`,
];
const definitions: Record<DefinitionWan, { conseil: string; recommande?: boolean; resume: string; lignes: [string, string][] }> = {
  '720p': {
    conseil: 'Pour publier',
    recommande: true,
    resume: 'Image nette, une fois agrandie dans ton film.',
    lignes: [cout('720p')],
  },
  '480p': {
    conseil: 'Pour les essais',
    resume: 'Image moins nette. Repasse en 720p pour la vidéo à publier.',
    lignes: [cout('480p')],
  },
};
</script>

<section class="{card} grid gap-bloc" aria-labelledby="tRun">
  <div class="flex items-baseline gap-3">
    <h2 id="tRun" class="flex items-center gap-2 text-lg font-semibold"><Clapperboard size={20} class="shrink-0 text-link" aria-hidden="true" />Création des vidéos</h2>
    <Enregistre section="run" />
  </div>
  <div class="grid w-fit grid-cols-2 gap-4" role="group" aria-label="Moteur des prochaines vidéos">
    {#each moteursVideo as key (key)}
      <CarteChoix titre={siteName(key)} {...cartes[key]} choisi={settings.moteurVideo === key} onclick={() => {
        settings.moteurVideo = key;
        changed('run');
      }}>
        {#snippet marque()}<MarqueIA site={key} />{/snippet}
      </CarteChoix>
    {/each}
  </div>
  <p class="text-sm">Ton film sort toujours en 1080p : ClipClap agrandit chaque vidéo au montage, quel que soit ton choix ici.</p>
  <div class="flex items-center gap-cartes">
    <p class="{hint} max-w-[70ch]" aria-live="polite">Ce choix vaut pour les prochaines vidéos. Une vidéo déjà demandée garde son moteur.
      {#if scenesLongues()}Tes prochains scénarios auront moins de scènes, plus longues. Ceux déjà commencés ne changent pas.{/if}</p>
    {#if estHiggsfield(settings.moteurVideo)}<Button size="sm" onclick={() => cleHiggsfield()}><KeyRound size={16} aria-hidden="true" />Gérer ma clé Higgsfield</Button>{/if}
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
