import { type Mix, margeScene } from './mix.ts';
import { emSousTitre, POLICE, SUB_STYLE } from './planMontage.ts';
import type { Timing } from './timing.ts';

/* Sous-titres mot par mot au format ASS, que FFmpeg incruste. L'aperçu lit les mêmes réglages. */
export interface Mot extends Timing {
  text: string;
}
export interface Groupe extends Timing {
  mots: Mot[];
  couleur: string;
  scene: number;
  /** Moins de 1 si un mot très long doit être réduit pour rester entre les marges */
  echelle: number;
}
/** Agrandissement du mot prononcé, en % : bref rebond, puis taille tenue. */
export const REBOND = { pointe: 116, tenu: 108, montee: 80, descente: 90 };

/** Un mot agrandi se colle au suivant : espace un peu plus large que celle de la police, en em. */
export const ESPACE = 0.1;
const temps = (s: number) => {
  const cs = Math.round(s * 100);
  const p2 = (n: number) => String(n).padStart(2, '0');
  return `${Math.floor(cs / 360000)}:${p2(Math.floor(cs / 6000) % 60)}:${p2(Math.floor(cs / 100) % 60)}.${p2(cs % 100)}`;
};
/** #RRVVBB vers l'ordre BBVVRR d'ASS */
const encre = (hex: string) => `&H${hex.slice(5, 7)}${hex.slice(3, 5)}${hex.slice(1, 3)}&`.toUpperCase();
// Accolades et barre oblique inverse commandent libass : dans une réplique, elles ne sont que du texte.
const litteral = (s: string) =>
  s
    .replace(/\{/g, '(')
    .replace(/\}/g, ')')
    .replace(/\\/g, '/')
    .replace(/[\r\n]+/g, ' ');

type Style = Pick<Mix, 'font' | 'marginV' | 'outline' | 'yellow' | 'positions'>;
/** Marge d'une réplique, en unités du fichier : 0 laisse celle du style. libass n'y lit que des entiers. */
const margePropre = (mix: Style, n: number | undefined, k: number) => {
  const marge = margeScene(mix, n);
  return marge === mix.marginV ? 0 : Math.round(marge * k);
};

/** `numeros` : numéro de chaque scène du film, dans l'ordre, pour retrouver sa position. */
export function buildAss(groupes: Groupe[], mix: Style, numeros: number[] = []) {
  const k = 1280 / SUB_STYLE.refHeight;
  const w = 720 / SUB_STYLE.refWidth;
  const n = (v: number) => String(Number(v.toFixed(2)));
  const taille = emSousTitre(mix.font) * POLICE.ligne * k;
  const espacement = POLICE.espacement * w;
  const lignes = groupes.flatMap((g) =>
    g.mots.map((actif) => {
      const base = Math.round(g.echelle * 100);
      const a = (pct: number) => Math.round(g.echelle * pct);
      const { pointe, tenu, montee, descente } = REBOND;
      const texte = g.mots
        .map((m) =>
          m === actif
            ? `{\\c${encre(g.couleur)}\\t(0,${montee},\\fscx${a(pointe)}\\fscy${a(pointe)})\\t(${montee},${montee + descente},\\fscx${a(tenu)}\\fscy${a(tenu)})}${litteral(m.text)}{\\r\\fscx${base}\\fscy${base}}`
            : litteral(m.text),
        )
        .join(`{\\fsp${n(espacement + (ESPACE * taille) / POLICE.ligne)}} {\\fsp${n(espacement)}}`);
      return `Dialogue: 0,${temps(actif.start)},${temps(actif.end)},Mots,,0,0,${margePropre(mix, numeros[g.scene], k)},,{\\fscx${base}\\fscy${base}}${texte}`;
    }),
  );
  if (!lignes.length) return '';
  return `[Script Info]
ScriptType: v4.00+
PlayResX: 720
PlayResY: 1280
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Mots,${POLICE.nom},${n(taille)},${mix.yellow ? '&H0000FFFF' : '&H00FFFFFF'},&H00FFFFFF,&H00000000,&H00000000,-1,0,0,0,100,100,${n(espacement)},0,1,${n(mix.outline * k)},0,2,${n(SUB_STYLE.marginL * w)},${n(SUB_STYLE.marginR * w)},${n(mix.marginV * k)},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${lignes.join('\n')}
`;
}

/** Phrases entières avec une position par scène. Même cadre et même style que ceux que FFmpeg donne au SRT :
    déplacer une scène ne doit rien changer aux autres. */
export function buildAssPhrases(cues: (Timing & { text: string; scene: number })[], mix: Style, numeros: number[]) {
  if (!cues.length) return '';
  const lignes = cues.map(
    (c) => `Dialogue: 0,${temps(c.start)},${temps(c.end)},Phrases,,0,0,${margePropre(mix, numeros[c.scene], 1)},,${litteral(c.text)}`,
  );
  return `[Script Info]
ScriptType: v4.00+
PlayResX: ${SUB_STYLE.refWidth}
PlayResY: ${SUB_STYLE.refHeight}
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Phrases,${POLICE.nom},${(emSousTitre(mix.font) * POLICE.ligne).toFixed(2)},${mix.yellow ? '&H0000FFFF' : '&H00FFFFFF'},&H00FFFFFF,&H00000000,&H00000000,-1,0,0,0,100,100,${POLICE.espacement},0,1,${mix.outline},0,2,${SUB_STYLE.marginL},${SUB_STYLE.marginR},${mix.marginV},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${lignes.join('\n')}
`;
}
