import { spokenWords } from './timing';

const PETITS = 'zero un deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze seize'.split(' ');
const DIZAINES = ['', 'dix', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante', 'soixante', 'quatre vingt', 'quatre vingt'];
const PALIERS: [number, string][] = [
  [1e9, 'milliard'],
  [1e6, 'million'],
  [1000, 'mille'],
  [100, 'cent'],
];

/** Un nombre tel qu’il se dit, sans accent, trait d’union ni pluriel : 200 devient « deux cent ». */
function enLettres(n: number): string {
  if (n < 17) return PETITS[n];
  if (n < 20) return `dix ${PETITS[n - 10]}`;
  if (n < 100) {
    const dizaine = Math.floor(n / 10);
    // 70 et 90 se comptent depuis la dizaine d’avant : « soixante et onze », « quatre vingt onze ».
    const reste = (n % 10) + (dizaine === 7 || dizaine === 9 ? 10 : 0);
    if (!reste) return DIZAINES[dizaine];
    return `${DIZAINES[dizaine]}${n % 10 === 1 && dizaine < 8 ? ' et ' : ' '}${enLettres(reste)}`;
  }
  const [palier, nom] = PALIERS.find(([p]) => n >= p) ?? PALIERS[3];
  const combien = Math.floor(n / palier);
  // On dit « cent » et « mille », mais « un million ».
  const debut = combien > 1 || palier > 1000 ? `${enLettres(combien)} ${nom}` : nom;
  return n % palier ? `${debut} ${enLettres(n % palier)}` : debut;
}

/** Les mots d’une réplique avec ses nombres en lettres, pour comparer « 200 » et « deux cents ». Ne sert ni au texte affiché ni au calage. */
export function motsDits(text: string) {
  // « 10 000 » est un seul nombre.
  return spokenWords(text.replace(/(?<=\b\d{1,3})[ \u00a0\u202f.](?=\d{3}\b)/g, '')).flatMap((mot) =>
    /^\d{1,12}$/.test(mot) ? enLettres(Number(mot)).split(' ') : mot.replace(/^(vingt|cent|million|milliard)s$/, '$1'),
  );
}

const SUITE = 'vingt|trente|quarante|cinquante|soixante|cent|mille|million|milliard';
// « Un » seul est surtout un article. Il ne compte que s’il finit un nombre, comme dans « vingt et un ».
const NOMBRE = new RegExp(`\\b(?:\\d+|${PETITS.filter((m) => m !== 'un').join('|')}|${SUITE}|(?<=\\b(?:${SUITE})(?: et)? )une?)\\b`, 'g');
/** Les nombres d’une réplique déjà passée par `motsDits`, dans l’ordre. */
export const nombres = (mots: string[]) => (mots.join(' ').match(NOMBRE) ?? []).join(' ').replace(/\bune\b/g, 'un');
