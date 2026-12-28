import { type Camera, cameras } from './camera';
import { characterStyle } from './characterStyles';

export const debits = ['', 'Posé', 'Naturel', 'Vif'];
export interface Role {
  nom: string;
  styleId?: string;
  accent: string;
  debit: string;
}
/** `rendu` part à l’IA. `image` et `palette` ne servent qu’à l’écran : un portrait du catalogue déjà éclairé ainsi. */
// Une même image dessinée par ChatGPT, sous cinq lumières : le personnage et le décor ne changent pas, on compare la lumière seule.
export const ambiances = [
  {
    nom: 'Nuit urbaine',
    image: '/ambiances/nuit-urbaine.jpg',
    palette: ['#0b1026', '#1fb6d9', '#d9358f', '#f2b441'],
    rendu: 'Des néons cyan et magenta se reflètent sur les surfaces humides. Les visages restent lisibles dans les ombres bleues.',
  },
  {
    nom: 'Drame intime',
    image: '/ambiances/drame-intime.jpg',
    palette: ['#1c1a22', '#5b4636', '#a98262', '#d9c9b4'],
    rendu: 'Une lumière latérale douce détache les visages sur des fonds sobres. Les tons terre et le grain fin unifient les plans.',
  },
  {
    nom: 'Comédie solaire',
    image: '/ambiances/comedie-solaire.jpg',
    palette: ['#6bbfe8', '#ffe3b0', '#ffb36b', '#f7f3ea'],
    rendu: 'Une lumière diffuse et chaude éclaire les décors pastel. Les ombres sont courtes et les couleurs franches.',
  },
  {
    nom: 'Suspense',
    image: '/ambiances/suspense.jpg',
    palette: ['#0d1118', '#2b3a4a', '#5c1f24', '#e0a04a'],
    rendu:
      'Des sources de lumière ponctuelles découpent les silhouettes. Les ombres froides contrastent avec une touche ambrée sur l’indice.',
  },
  {
    nom: 'Conte lumineux',
    image: '/ambiances/conte-lumineux.jpg',
    palette: ['#b99ae0', '#e9d3f2', '#f3c776', '#7c5a86'],
    rendu: 'Des contre-jours dorés soulignent les contours. Une brume légère adoucit les lointains dans une palette lilas et or.',
  },
];
export interface Regie {
  ambiance?: string;
  roles: Role[];
  camera?: Camera;
}
export function erreurRegie({ roles }: Regie) {
  const noms = new Set<string>();
  for (const role of roles) {
    const nom = role.nom.trim().toLowerCase();
    if (!nom) return 'Indique un nom ou un rôle pour chaque personnage.';
    if (noms.has(nom)) return 'Regroupe les choix du même personnage sur une seule ligne.';
    noms.add(nom);
    if (!role.accent.trim() && !role.debit && !role.styleId) return 'Choisis au moins un réglage par personnage ou retire la ligne.';
  }
  return '';
}
export function regieValide(value: unknown): value is Regie {
  const regie = value as Regie | null;
  return (
    Array.isArray(regie?.roles) &&
    (regie.ambiance === undefined || ambiances.some((a) => a.nom === regie.ambiance)) &&
    (regie.camera === undefined || cameras.includes(regie.camera)) &&
    regie.roles.every(
      (role) =>
        typeof role?.nom === 'string' &&
        typeof role.accent === 'string' &&
        debits.includes(role.debit) &&
        (role.styleId === undefined || !!characterStyle(role.styleId)),
    ) &&
    !erreurRegie(regie)
  );
}
export function briefRegie(regie?: Regie) {
  if (!regie) return '';
  return (
    'DIRECTION ARTISTIQUE — Ces choix remplacent les réglages précédents. Tout réglage omis redevient automatique.\n' +
    JSON.stringify({
      ...regie,
      ...(regie.ambiance && {
        lumière:
          ambiances.find((a) => a.nom === regie.ambiance)?.rendu +
          ' Intègre cette palette et cette lumière dans chaque prompt image de scène, la miniature et chaque prompt vidéo. Conserve les couleurs propres aux personnages, les lieux, les heures et les planches sur fond blanc.',
      }),
      roles: regie.roles.map(({ styleId, ...role }) => {
        const style = characterStyle(styleId);
        return style ? { ...role, univers: [style.label, style.intro, style.text].join(' ') } : role;
      }),
    })
  );
}
