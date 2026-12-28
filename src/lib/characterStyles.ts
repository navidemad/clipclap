// AI Cash Factory, « Les personnages » (14 décembre 2026).
// https://www.skool.com/aicashfactory/classroom/c509d61f?md=182bbc1328324bc292efc1b3bc5bc8b8
import catalog from './characterStyles.json';

// Différencier les portraits sans changer la demande des anciens brouillons.
const variants = new Set(['drama-humanoide', 'drama-liquide', 'drama-bubbletea', 'drama-tasse', 'drama-diamant']);

// Les identifiants sont enregistrés dans les brouillons, indépendamment du classement et du libellé.
export const styles = catalog.groups.flatMap((group) =>
  group.styles.map(({ id, name, text, image }) => ({
    id,
    portrait: id.startsWith('drama-'),
    name,
    label: variants.has(id) ? name + ' · portrait' : name,
    image: `/personnages/${image}`,
    group: group.name,
    intro: group.intro,
    text,
    common: catalog.common,
    get prompt() {
      return [this.intro, this.text, this.common].filter(Boolean).join(' ');
    },
  })),
);

export type CharacterStyle = (typeof styles)[number];
export const families = catalog.groups.map(({ name }) => ({
  name,
  label: name === 'Objets et machines' ? 'Objets' : name === 'Portraits Drama' ? 'Drama' : name,
}));

export const characterStyle = (id?: string) => styles.find((style) => style.id === id);

const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('œ', 'oe');

// Un exemple de chaque famille, pour découvrir la bibliothèque sans la parcourir.
const populaires = ['drama-classique', 'fruits-humanoides', 'drama-verre', 'smartphones', 'tasses-cafe', 'humains-comedie', 'animaux'];

/** La bibliothèque rangée : d’abord ce qui se rapproche de l’histoire, sinon les styles populaires, puis famille par famille. Aucun style n’y est deux fois. */
export function rangerStyles(query: string, family = '', conseille?: string): { nom: string; styles: CharacterStyle[] }[] {
  const words = fold(query).trim().split(/\s+/);
  const trouves = styles.filter((style) => {
    if (family && style.group !== family) return false;
    const label = fold(`${style.group} ${style.name}`);
    return words.every((word) => label.includes(word));
  });
  const premier = trouves.find((style) => style.id === conseille);
  const proches = premier
    ? [premier, ...trouves.filter((style) => style !== premier && style.group === premier.group)]
    : populaires.flatMap((id) => trouves.find((style) => style.id === id) ?? []);
  // Une recherche ou une famille se lit d’un bloc : la découper ferait chercher deux fois.
  if (query.trim() || family) return [{ nom: '', styles: [...new Set([...proches, ...trouves])] }].filter((s) => s.styles.length);
  return [
    { nom: premier ? 'Proches de ton histoire' : 'Populaires', styles: proches },
    ...families.map(({ name, label }) => ({ nom: label, styles: trouves.filter((s) => s.group === name && !proches.includes(s)) })),
  ].filter((s) => s.styles.length);
}
