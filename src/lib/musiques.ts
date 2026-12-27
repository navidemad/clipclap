// Lu aussi par la coquille, qui envoie la musique choisie au téléphone : ici, ni import, ni état Svelte, ni appel à une IA (`musiques.svelte.ts`).
type SonTikTok = { titre: string; artiste: string; id: string };
type Plan = { n: number; title: string; dur: number };

export interface Son {
  id: string;
  titre: string;
  ambiance: string;
}
const selection: Record<string, string[]> = {
  Drame: [
    'КАМИН (Kamin) — EMIN feat. JONY',
    'Another Love — Tom Odell',
    'Je te laisserai des mots — Patrick Watson',
    'Lovely — Billie Eilish & Khalid',
    'Daylight — David Kushner',
  ],
  Chaos: ['BATIDA FUNK MEDLEY', 'MONTAGEM TOMADA', 'MONTAGEM CORAL', 'METAMORPHOSIS — INTERWORLD', 'Murder In My Mind — Kordhell'],
  Revanche: ['GLORY — Ogryzek', 'Murder Plot — Kordhell', 'NEON BLADE — MoonDeity', 'RAVE — Dxrk', 'Override — KSLV Noh'],
  Suspense: [
    'The Perfect Girl — Mareux',
    'After Dark — Mr.Kitty',
    'Gallowdance — Lebanon Hanover',
    'Little Dark Age — MGMT',
    'The Alien — Ben Salisbury & Geoff Barrow',
  ],
  Nostalgie: [
    'Memory Reboot — VØJ & Narvent',
    'Snowfall — Øneheart & reidenshi',
    'Resonance — HOME',
    'Space Song — Beach House',
    'Past Lives — BØRNS',
  ],
  Amour: [
    'Until I Found You — Stephen Sanchez',
    'Here With Me — d4vd',
    'Those Eyes — New West',
    'Dandelions — Ruth B.',
    'Apocalypse — Cigarettes After Sex',
  ],
};
export const catalogue: Son[] = Object.entries(selection).flatMap(([ambiance, titres]) =>
  titres.map((titre) => ({ id: titre, titre, ambiance })),
);
const IMPORTS = 'Imports TikTok';
export function sonImporte(son: SonTikTok): Son {
  const titre = [son.titre, son.artiste].filter(Boolean).join(' — ');
  return { id: son.id ? 'tt:' + son.id : 'nom:' + titre.toLowerCase(), titre, ambiance: IMPORTS };
}
/** Un son venu d’une vidéo importée n’est pas dans le catalogue de ClipClap : il a pu être retiré ou réservé à son auteur. */
export const horsCatalogue = (son: Son) => son.ambiance === IMPORTS;
export function retenirSon(liste: Bibliotheque, son: SonTikTok) {
  const cle = sonImporte(son).id;
  liste.imports = [son, ...liste.imports.filter((s) => sonImporte(s).id !== cle)];
}
export const lienSon = (son: Son) =>
  /^tt:\d{1,22}$/.test(son.id)
    ? `https://www.tiktok.com/music/-${son.id.slice(3)}`
    : `https://www.tiktok.com/search?q=${encodeURIComponent(son.titre.replace(' (Kamin)', '').replace(' — ', ' '))}`;
export interface Bibliotheque {
  imports: SonTikTok[];
  favoris: string[];
  films: Record<string, string>;
  reperes: Record<string, number>;
  /** Les trois idées de ChatGPT par film, de la meilleure à la moins bonne : les perdre ferait payer une seconde demande. */
  idees: Record<string, Idee[]>;
}
type Idee = { id: string; scene?: number; raison: string };
const RAISON_MAX = 160;
function lireIdees(data: unknown, ids: Set<string>): Record<string, Idee[]> {
  const lues = Object.entries(data ?? {}).map(([film, idees]) => [
    film,
    (Array.isArray(idees) ? idees : [])
      .filter((i) => ids.has(i?.id) && typeof i.raison === 'string' && i.raison.trim())
      .slice(0, 3)
      .map(({ id, scene, raison }) => ({
        id,
        ...(Number.isSafeInteger(scene) && scene > 0 && { scene }),
        raison: raison.slice(0, RAISON_MAX),
      })),
  ]);
  return Object.fromEntries(lues.filter(([, idees]) => idees.length));
}
export function bibliotheque(data?: Partial<Bibliotheque> | null): Bibliotheque {
  const imports = Array.isArray(data?.imports)
    ? data.imports.filter(
        (s) =>
          typeof s?.titre === 'string' &&
          s.titre.trim() &&
          s.titre.length <= 120 &&
          typeof s.artiste === 'string' &&
          s.artiste.length <= 80 &&
          typeof s.id === 'string' &&
          /^\d{0,22}$/.test(s.id),
      )
    : [];
  const uniques = [...new Map(imports.map((s) => [sonImporte(s).id, s])).values()];
  const ids = new Set([...catalogue, ...uniques.map(sonImporte)].map((s) => s.id));
  const films = Object.fromEntries(Object.entries(data?.films ?? {}).filter(([, id]) => ids.has(id)));
  return {
    imports: uniques,
    favoris: Array.isArray(data?.favoris) ? data.favoris.filter((id) => ids.has(id)) : [],
    films,
    reperes: Object.fromEntries(
      Object.entries(data?.reperes ?? {}).filter(([id, n]) => Object.hasOwn(films, id) && Number.isSafeInteger(n) && n > 0),
    ),
    idees: lireIdees(data?.idees, ids),
  };
}
/** Tous les titres proposés : ceux des vidéos importées, puis le catalogue. */
export const sonsDe = (liste: Bibliotheque) => [...liste.imports.map(sonImporte), ...catalogue];
/** Nom et lien de la musique choisie pour un film. Le lien vient toujours de `lienSon`, jamais des données lues. */
export function musiqueChoisie(data: unknown, film: string) {
  const liste = bibliotheque(data as Partial<Bibliotheque>);
  const son = sonsDe(liste).find((s) => s.id === liste.films[film]);
  return son && { titre: son.titre, lien: lienSon(son) };
}
export async function lireMusiques() {
  const { musiques } = await window.studio.stockage.lire('musiques');
  return bibliotheque(musiques as Bibliotheque);
}
let file = Promise.resolve();
export function modifierMusiques(modifier: (liste: Bibliotheque) => void) {
  const operation = file.then(async () => {
    const liste = await lireMusiques();
    modifier(liste);
    await window.studio.stockage.ecrire({ musiques: liste });
    return liste;
  });
  file = operation.then(
    () => {},
    () => {},
  );
  return operation;
}
export interface Conseil {
  son: Son;
  /** Absente si le scénario ne désigne aucune scène du film. */
  scene?: number;
  /** Écrite par l’IA. Vide quand personne ne l’a donnée : l’écran n’en invente pas. */
  raison: string;
}
export function conseils(texte: string, scenes: Plan[], sons: Son[]): Conseil[] {
  const lignes = JSON.parse(texte.trim().replace(/^```(?:json)?\s*|\s*```$/g, ''));
  if (!Array.isArray(lignes) || lignes.length !== 3 || new Set(lignes.map((l) => l.index)).size !== 3) throw Error();
  return lignes.map(({ index, scene, raison }) => {
    if (!Number.isInteger(index) || !sons[index] || !scenes.some((s) => s.n === scene) || typeof raison !== 'string' || !raison.trim())
      throw Error();
    return { son: sons[index], scene, raison: raison.slice(0, RAISON_MAX) };
  });
}
/** Les idées de ChatGPT gardées avec le film. */
export function ideesGardees(liste: Bibliotheque, film: string): Conseil[] {
  const sons = sonsDe(liste);
  return (liste.idees[film] ?? []).flatMap(({ id, scene, raison }) => {
    const son = sons.find((s) => s.id === id);
    return son ? [{ son, scene, raison }] : [];
  });
}
/** Garde les idées reçues pour un film. */
export function retenirIdees(liste: Bibliotheque, film: string, conseils: Conseil[]) {
  liste.idees = { ...liste.idees, [film]: conseils.map(({ son, scene, raison }) => ({ id: son.id, scene, raison })) };
}

// Le scénariste connaît toute l’histoire : il nomme l’ambiance, la scène et la raison dans l’en-tête du scénario.
const ligneMusique = /^Musique\s*:\s*(\p{L}+)\s*,\s*sc[èe]ne\s+(\d+)\s*[—–-]\s*(.+)$/iu;
/** Trois titres au plus, sans appel IA. Un film sans cette ligne n’a que le morceau gardé depuis le Radar. */
export function suggestions(meta: string[], scenes: Plan[], favoris: string[] = [], musiqueRadar?: string): Conseil[] {
  if (!scenes.length) return [];
  const [, ambiance = '', numero, raison = ''] = meta.map((m) => m.match(ligneMusique)).find((m) => m) ?? [];
  const scene = scenes.find((s) => s.n === Number(numero))?.n;
  const radar = catalogue.find((s) => s.id === musiqueRadar);
  const titres = catalogue
    .filter((s) => s.ambiance.toLowerCase() === ambiance.toLowerCase() && s !== radar)
    .sort((a, b) => Number(favoris.includes(b.id)) - Number(favoris.includes(a.id)))
    .slice(0, radar ? 2 : 3)
    .map((son): Conseil => ({ son, scene, raison: raison.slice(0, RAISON_MAX) }));
  return radar ? [...titres, { son: radar, scene, raison: '' }] : titres;
}

export function repere(scenes: Plan[], numero: number | undefined) {
  const index = scenes.findIndex((s) => s.n === numero);
  if (index < 0) return '';
  const secondes = scenes.slice(0, index).reduce((t, s) => t + s.dur, 0);
  return `Scène ${numero} · ${scenes[index].title} · ${Number(secondes.toFixed(2)).toLocaleString('fr-FR')} s`;
}
