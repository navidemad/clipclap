<script lang="ts">
import { conceptsConseilles } from '@/lib/conseilConcept';
import { type Ecran, ongletsCreation, stadeDe } from '@/lib/creation';
import { stepOf } from '@/lib/filmSteps';
import { conseiller } from '@/lib/recommandation';
import { type NouveauPersonnage, nomEnDouble } from '@/lib/serie';
import Adaptation from '../Adaptation.svelte';
import ChoixDuree from '../create/ChoixDuree.svelte';
import ChoixTon from '../create/ChoixTon.svelte';
import CorrigerTexte from '../create/CorrigerTexte.svelte';
import EtapeDemande from '../create/EtapeDemande.svelte';
import FaconDeFaire from '../create/FaconDeFaire.svelte';
import ListeConcepts from '../create/ListeConcepts.svelte';
import NouveauxPersonnages from '../create/NouveauxPersonnages.svelte';
import TexteCourt from '../create/TexteCourt.svelte';
import TypesImport from '../create/TypesImport.svelte';
import Onglets from '../Onglets.svelte';
import { card } from '../ui';
import { sections } from './exemples';
import { motif } from './Legendes.svelte';

let demoNouveaux = $state<NouveauPersonnage[] | undefined>([{ nom: 'Maëlle', role: '', type: 'Humain' }]);
const demoSerie = { personnages: 'Maëlle · voix grave' };
let demoEcran = $state<Ecran>('ambiance');
const demoBrouillon = {
  turns: [],
  url: 'https://www.tiktok.com/',
  transcript: '',
  frames: [],
  options: [],
  ctype: '',
  changes: '',
  regles: ['personnages' as const],
};
const demoOnglets = $derived(
  ongletsCreation(demoEcran, demoBrouillon, { current: stadeDe(demoEcran), reached: stepOf('Personnages'), pret: true, contenu: true }),
);
const demoConseil = conseiller({
  idee: 'Le téléphone de ma sœur affiche un message : elle a menti et trahi son mari. Un seul écran suffit.',
  duree: 45,
});
const demoPistes = conceptsConseilles(
  '## Concept 1 — La fausse médaille\nSon prix est encore collé au dos.\n\n## Concept 2 — Le piano fantôme\nIl lève les mains, le morceau continue.\n\n## Concept 3 — Le faux prince\nLe cocher lui rend sa caution.\n\nMon choix — Le piano fantôme. On comprend la triche en un seul plan.',
);
</script>

<section class="{card} grid gap-4" aria-labelledby="kAdapt">
  <div class="flex items-center gap-3">
    <h2 id="kAdapt" tabindex="-1" class="scroll-mt-6 mr-auto text-xl font-semibold">{sections.kAdapt}</h2>
    {@render motif('Conseil')}
  </div>
  <Adaptation conseil={demoConseil.personnage} />
  {@render motif('Écrans de la création')}
  <div class="bg-partie px-cartes"><Onglets etape="Histoire" onglets={demoOnglets} onaller={(cle) => (demoEcran = cle as Ecran)} /></div>
  {@render motif('Façon de faire')}
  <FaconDeFaire />
  {@render motif('Texte trop court')}
  <TexteCourt ecart={{ parole: 5, film: '70 à 80 s' }} />
  {@render motif('Vignette de choix')}
  {@render motif('Durée')}
  <ChoixDuree conseil={demoConseil.duree} />
  <ChoixTon libre="Selon ton idée" conseils={demoConseil.tons} />
  {@render motif('Demande')}
  <EtapeDemande chat={false} writer="Claude" writingStatus="" onmodifier={() => {}} />
  {@render motif('Suite d’une série')}
  <div class="max-w-[1040px]"><NouveauxPersonnages bind:personnages={demoNouveaux} double={nomEnDouble({ bible: demoSerie, nouveaux: demoNouveaux })} locked={false} onchange={() => {}} /></div>
  {@render motif('Concept conseillé')}
  {#if demoPistes}<div><ListeConcepts pistes={demoPistes} auteur="Claude" busy={false} onchoisir={() => {}} /></div>{/if}
  {@render motif('Modifier moi-même')}
  <CorrigerTexte texte={'## Le piano fantôme\nLéa donne son premier concert. Un citron lui offre des fleurs.'} oncorriger={() => {}} focus={false} />
  {@render motif('Fichiers à importer')}
  <TypesImport />
</section>
