import { type Camera, cameras } from './camera';
import { characterStyle } from './characterStyles';

export const debits = ['', 'Posé', 'Naturel', 'Vif'];
export interface Role {
  nom: string;
  styleId?: string;
  accent: string;
  debit: string;
}
export interface Regie {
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
      roles: regie.roles.map(({ styleId, ...role }) => {
        const style = characterStyle(styleId);
        return style ? { ...role, univers: [style.label, style.intro, style.text].join(' ') } : role;
      }),
    })
  );
}
