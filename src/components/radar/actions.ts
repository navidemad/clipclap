import type { PistesRadar } from '@/lib/radarAnalyse';

/** Ce que chaque écran du Radar peut faire d'une vidéo. Une seule prop, pour que tous les boutons « Adapter » se comportent pareil. */
export type ActionsRadar = {
  /** Vidéo TikTok → projet qui l'utilise : `pkg:` quand un scénario existe, sinon un brouillon commencé. */
  projets: ReadonlyMap<string, string>;
  occupe: boolean;
  onadapter: (url: string, pistes?: PistesRadar) => void;
  onouvrir: (key: string) => void;
};
