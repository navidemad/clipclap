import BookOpen from '@lucide/svelte/icons/book-open';
import Clapperboard from '@lucide/svelte/icons/clapperboard';
import Clock from '@lucide/svelte/icons/clock';
import FileText from '@lucide/svelte/icons/file-text';
import Fingerprint from '@lucide/svelte/icons/fingerprint-pattern';
import Globe from '@lucide/svelte/icons/globe';
import Hash from '@lucide/svelte/icons/hash';
import KeyRound from '@lucide/svelte/icons/key-round';
import Layers from '@lucide/svelte/icons/layers';
import Library from '@lucide/svelte/icons/library';
import Music from '@lucide/svelte/icons/music';
import Skull from '@lucide/svelte/icons/skull';
import Sparkles from '@lucide/svelte/icons/sparkles';
import Trophy from '@lucide/svelte/icons/trophy';
import Waypoints from '@lucide/svelte/icons/waypoints';
import Zap from '@lucide/svelte/icons/zap';

const ICONES: Record<string, typeof FileText> = {
  Thème: Sparkles,
  Univers: Globe,
  'Durée prévue': Clock,
  Scènes: Clapperboard,
  Parties: Layers,
  Série: Library,
  Épisode: Hash,
  'Histoire cumulée': BookOpen,
  Secrets: KeyRound,
  'Fils ouverts': Waypoints,
  Signature: Fingerprint,
  Cliffhanger: Zap,
  Musique: Music,
  'La règle du méchant': Skull,
  'Le prix final': Trophy,
};
/** Icône d’une ligne de la fiche. L’IA invente parfois un libellé : il garde une icône neutre. */
export const iconeFiche = (nom: string) => ICONES[nom] ?? FileText;
