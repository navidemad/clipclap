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

// Présenter les six familles dès les sept premières vignettes, puis alterner les
// planches et les portraits pour ne pas reléguer une famille en fin de liste.
const featured = ['drama-classique', 'fruits-humanoides', 'drama-verre', 'smartphones', 'tasses-cafe', 'humains-comedie', 'animaux'];
const gallery = featured.map(characterStyle).filter((style) => style !== undefined);
const others = styles.filter((style) => !featured.includes(style.id));
const portraits = others.filter((style) => style.portrait);
const boards = others.filter((style) => !style.portrait);
for (let i = 0; i < Math.max(boards.length, portraits.length); i += 2) {
  gallery.push(...portraits.slice(i, i + 2), ...boards.slice(i, i + 2));
}

export function matchingStyles(query: string, family = '') {
  if (family === 'popular' || family === 'selection') {
    if (!query.trim()) return gallery.slice(0, family === 'popular' ? featured.length : 20);
    family = '';
  }
  const words = fold(query).trim().split(/\s+/);
  return gallery.filter((style) => {
    if (family && style.group !== family) return false;
    const label = fold(`${style.group} ${style.name}`);
    return words.every((word) => label.includes(word));
  });
}
