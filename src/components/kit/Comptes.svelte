<script lang="ts">
import Check from '@lucide/svelte/icons/check';
import HardDrive from '@lucide/svelte/icons/hard-drive';
import { toast } from '@/lib/feedback.svelte';
import AccountGuide from '../AccountGuide.svelte';
import CarteService from '../CarteService.svelte';
import CleHiggsfield from '../CleHiggsfield.svelte';
import ConfidentialiteGrok from '../ConfidentialiteGrok.svelte';
import ListeCourte from '../ListeCourte.svelte';
import { hint } from '../ui';
import { motif, name } from './Legendes.svelte';

const cleDemo = {
  etat: async () => ({ cle: false }),
  enregistrer: async () => {},
  oublier: async () => {},
  estimer: async () => ({ usd: 0.48 }),
};
</script>

{@render motif('Préparation')}
<p class={hint}>L’accueil d’un nouveau projet tant qu’un service utile manque. Il montre les cartes des comptes ci-dessous, sans report possible.</p>
{@render motif('Comptes')}
<AccountGuide site="gpt" writing demo />
<ul class="grid grid-cols-3 gap-cartes">
  <CarteService etape={{ cle: 'ecrire', titre: 'Écrire', portee: 'Utilisé pour tes prochains textes' }} site="claude" choix={['claude', 'gpt']} usage="Adapte l’histoire, puis rédige les scènes et les répliques." etat="ok" quota={[{ reste: 43, heures: 168, fin: Date.now() + 144e6 }, { reste: 6, heures: 5, fin: Date.now() + 72e5 }]} onconnecter={()=>toast('Exemple du kit, sans ouvrir de connexion')} onverifier={()=>toast('Exemple du kit, sans ouvrir de connexion')} />
  <CarteService etape={{ cle: 'dessiner', titre: 'Dessiner' }} site="gpt" usage="Dessine les personnages, les images et la miniature." etat="checking" />
  <CarteService etape={{ cle: 'animer', titre: 'Animer', portee: 'Utilisé pour tes prochaines vidéos' }} site="wan" choix={['grok', 'wan', 'seedance']} usage="Anime chaque scène avec le son. Payant à la seconde avec ta clé Higgsfield." etat="panne" onconnecter={()=>toast('Exemple du kit, sans ouvrir de connexion')} onverifier={()=>toast('Exemple du kit, sans ouvrir de connexion')} />
  <CarteService site="claude" usage="Tu écris avec ChatGPT, donc Claude ne sert pas. Il servirait si tu le choisissais dans « Écrire »." etat="bad" onconnecter={()=>toast('Exemple du kit, sans ouvrir de connexion')} onverifier={()=>toast('Exemple du kit, sans ouvrir de connexion')} />
</ul>
{@render motif('Confidentialité de Grok')}
<div class="max-w-md text-sm"><ConfidentialiteGrok /></div>
{@render motif('Clé Higgsfield')}
<CleHiggsfield service={cleDemo} />
{@render motif('Compte Dreamina')}
<ul class="grid grid-cols-3 gap-cartes">
  <CarteService etape={{ cle: 'animer', titre: 'Animer', portee: 'Utilisé pour tes prochaines vidéos' }} site="seedance" choix={['grok', 'wan', 'seedance']} usage="Anime chaque scène avec le son. Payant avec les crédits de ton compte Dreamina." etat="ok" credits={5000} onconnecter={()=>toast('Exemple du kit, sans ouvrir de connexion')} onverifier={()=>toast('Exemple du kit, sans ouvrir de connexion')} ondeconnecter={()=>toast('Exemple du kit, aucun compte relié')} />
</ul>
{@render motif('Liste courte')}
<div class="grid max-w-lg grid-cols-2 gap-cartes">
  <ListeCourte titre="Inclus" Icone={Check} lignes={['Tes films', 'Tes réglages']} />
  <ListeCourte titre="À garder à part" Icone={HardDrive} lignes={['Tes MP4 déjà exportés']} />
</div>
{@render motif('Radar sans accès')}
<p class={hint}>{@render name('RadarAcces.svelte')} dit sur toute la largeur ce qu’apporte le Radar, puis demande le fichier .radar.</p>
