<script lang="ts">
import { toast } from '@/lib/feedback.svelte';
import AccountGuide from '../AccountGuide.svelte';
import CarteService from '../CarteService.svelte';
import CleHiggsfield from '../CleHiggsfield.svelte';
import ConfidentialiteGrok from '../ConfidentialiteGrok.svelte';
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
  <CarteService etape={{ cle: 'ecrire', titre: 'Écrire' }} site="claude" choix={['claude', 'gpt']} usage="Adapte l’histoire, puis rédige les scènes et les répliques." etat="ok" quota={[{ reste: 43, heures: 168, fin: Date.now() + 144e6 }, { reste: 6, heures: 5, fin: Date.now() + 72e5 }]} onconnecter={()=>toast('Exemple du kit, sans ouvrir de connexion')} onverifier={()=>toast('Exemple du kit, sans ouvrir de connexion')} />
  <CarteService etape={{ cle: 'dessiner', titre: 'Dessiner' }} site="gpt" usage="Dessine les personnages, les images et la miniature." etat="checking" />
  <CarteService etape={{ cle: 'animer', titre: 'Animer' }} site="wan" choix={['grok', 'wan']} usage="Anime chaque scène avec le son. Payant à la seconde avec ta clé Higgsfield." etat="panne" onconnecter={()=>toast('Exemple du kit, sans ouvrir de connexion')} onverifier={()=>toast('Exemple du kit, sans ouvrir de connexion')} />
  <CarteService site="claude" usage="Tu écris avec ChatGPT, donc Claude ne sert pas. Il servirait si tu le choisissais dans « Écrire »." etat="bad" onconnecter={()=>toast('Exemple du kit, sans ouvrir de connexion')} onverifier={()=>toast('Exemple du kit, sans ouvrir de connexion')} />
</ul>
{@render motif('Confidentialité de Grok')}
<div class="max-w-md text-sm"><ConfidentialiteGrok /></div>
{@render motif('Clé Higgsfield')}
<CleHiggsfield service={cleDemo} />
{@render motif('Radar sans accès')}
<p class={hint}>{@render name('RadarAcces.svelte')} dit sur toute la largeur ce qu’apporte le Radar, puis demande le fichier .radar.</p>
