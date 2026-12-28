<script lang="ts">
import { type Ecran, parcoursDe } from '@/lib/creation';
import { conseiller } from '@/lib/recommandation';
import Adaptation from '../Adaptation.svelte';
import ChoixDuree from '../create/ChoixDuree.svelte';
import ChoixTon from '../create/ChoixTon.svelte';
import EtapeDemande from '../create/EtapeDemande.svelte';
import SuiteEcrans from '../create/SuiteEcrans.svelte';
import { card } from '../ui';
import { sections } from './exemples';
import { motif } from './Legendes.svelte';

let demoEcran = $state<Ecran>('ambiance');
const demoConseil = conseiller({
  idee: 'Le téléphone de ma sœur affiche un message : elle a menti et trahi son mari. Un seul écran suffit.',
  duree: 45,
});
</script>

<section class="{card} grid gap-4" aria-labelledby="kAdapt">
  <div class="flex items-center gap-3">
    <h2 id="kAdapt" tabindex="-1" class="scroll-mt-6 mr-auto text-xl font-semibold">{sections.kAdapt}</h2>
    {@render motif('Conseil')}
  </div>
  <Adaptation conseil={demoConseil.personnage} />
  {@render motif('Écrans de la création')}
  <SuiteEcrans ecrans={parcoursDe({})} ecran={demoEcran} ouverts onaller={(e) => (demoEcran = e)} />
  {@render motif('Vignette de choix')}
  {@render motif('Durée')}
  <ChoixDuree conseil={demoConseil.duree} />
  <ChoixTon libre="Selon ton idée" conseils={demoConseil.tons} />
  {@render motif('Demande')}
  <EtapeDemande chat={false} writer="Claude" writingStatus="" onmodifier={() => {}} />
</section>
