<script lang="ts">
import FolderOpen from '@lucide/svelte/icons/folder-open';
import Settings from '@lucide/svelte/icons/settings';
import { toast } from '@/lib/feedback.svelte';
import RailFilm from '../RailFilm.svelte';
import RailIntitule from '../RailIntitule.svelte';
import SettingsNav, { type SettingsSection } from '../SettingsNav.svelte';
import { hint } from '../ui';
import Button from '../ui/Button.svelte';
import { motif } from './Legendes.svelte';

let settingsSection = $state<SettingsSection>('writing');
</script>

{@render motif('Rail')}
<p class={hint}>La barre latérale écrit le nom des commandes et l’état des films récents, les productions puis les adaptations. Réduite, elle garde le nom sous chaque icône.</p>
<div class="flex items-start gap-5">
  {#each [false, true] as reduit (reduit)}
    {const taille = $derived(reduit ? 'rail' : 'ligne')}
    {const icone = $derived(reduit ? 22 : 18)}
    <div class="flex flex-col border-r border-border-subtle bg-sunk py-3 {reduit ? 'w-24 items-center gap-2' : 'w-60 gap-1 px-3'}">
      <Button size={taille} variant="ghost"><FolderOpen size={icone} aria-hidden="true" />Projets</Button>
      {#each [['Productions',[['run','En production','1/3'],['bad','À régler','2/5']]],['Adaptations',[['wait','Adaptation','']]]] as const as [section, films] (section)}
        <div class="w-full">
          <RailIntitule label={section} {reduit} />
          <ul aria-label={reduit ? `${section}, barre réduite` : section} class="grid {reduit ? 'justify-items-center' : 'grid-cols-1'}">
            {#each films as [tone, etat, count] (tone)}
              <RailFilm project={{key:`draft:rail-${tone}`,title:'La Robe Volée',origin:'Vidéo',status:etat,at:0}} preview={null} {tone} {count} {etat} {reduit} active={tone === 'run'}
                detail="La Robe Volée · {etat}" onopen={()=>toast('Exemple de film')} />
            {/each}
          </ul>
        </div>
      {/each}
      <Button size={taille} variant="ghost" aria-current="page"><Settings size={icone} aria-hidden="true" />Réglages</Button>
    </div>
  {/each}
</div>
<div class="w-60"><SettingsNav current={settingsSection} onselect={v => settingsSection = v} /></div>
