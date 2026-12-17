import { type Camera, lireCamera } from './camera';
import { fits, type Timing } from './timing';
/* Lecture du package (repris du Studio de production).
   Contrat avec le metaprompt (section « TITRES DU PACKAGE ») :
   # 🎬 HISTOIRE : titre · ## 👤 PERSONNAGES DE RÉFÉRENCE · ## SURNOM — espèce… (planche en bloc de code)
   ## SCÈNE n — titre — n secondes (### PROMPT IMAGE, ### Version …) · ## MINIATURE · ligne [FIN DU PACKAGE].
   Après une coupure, SUITE reprend la scène interrompue : la dernière version d'une scène ou d'un personnage gagne. */

export interface Char {
  kind: 'char';
  name: string;
  desc: string;
  voice: string;
  jeu?: string;
  univers?: string;
  tag: string;
  note: string;
  lines: string[];
  sheet: string;
}
export interface Scene {
  timing?: Timing[];
  kind: 'scene';
  n: number;
  title: string;
  dur: number;
  refs: string;
  cont: string;
  durText: string;
  change: string;
  raccords?: { nom: string; debut: string; fin: string }[];
  inv: string;
  att: string;
  img: string;
  vid: string;
  vidLabel: string;
  extra: string[];
}
export interface Other {
  kind: 'other';
  title: string;
  lines: string[];
  prompts: string[];
}
export interface BlocItem {
  n: number;
  key: string;
  label: string;
  body: string;
}
export interface Bloc {
  kind: 'bloc';
  title: string;
  lines: string[];
  text: string;
  items?: BlocItem[];
}
export const champsSerie = {
  nom: 'Série',
  episode: 'Épisode',
  faits: 'Histoire cumulée',
  secrets: 'Secrets',
  questions: 'Fils ouverts',
  signature: 'Signature',
  archives: 'Personnages absents',
};
type Entete = Partial<Record<Exclude<keyof typeof champsSerie, 'episode'>, string> & { episode: number }>;
function lireSerie(meta: string[]): Entete {
  const valeurs: Entete = {};
  for (const [cle, label] of Object.entries(champsSerie)) {
    const ligne = meta.find((t) => t.split(':', 1)[0].trim() === label && t.includes(':'));
    const valeur = ligne?.slice(ligne.indexOf(':') + 1).trim();
    if (!valeur) continue;
    if (cle === 'episode') {
      if (/^[1-9]\d{0,7}$/.test(valeur)) valeurs.episode = Number(valeur);
    } else valeurs[cle as Exclude<keyof typeof champsSerie, 'episode'>] = valeur;
  }
  return valeurs;
}

export interface Package {
  id: string;
  title: string;
  notes: string[];
  meta: string[];
  camera?: Camera;
  serie?: Entete;
  chars: Char[];
  bloc: Bloc | null;
  scenes: Scene[];
  others: Other[];
  end: boolean;
  continuation?: boolean;
}

export const norm = (s: unknown) =>
  String(s)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim();
const clean = (s: unknown) =>
  String(s)
    .replace(/^[^\p{L}\p{N}]+/u, '')
    .trim();
export const cap = (s: unknown) =>
  String(s)
    .toLowerCase()
    .replace(/(^|[\s'-])\p{L}/gu, (m) => m.toUpperCase());
const after = (t: string) => (t.includes(':') ? t.slice(t.indexOf(':') + 1).trim() : t);

const FIN_RE = /^\[?\s*FIN DU PACKAGE\s*\]?$/i;

type Block = Char | Scene | Other | Bloc;

export function parsePackage(src: string): Package {
  const doc = new DOMParser().parseFromString(src, 'text/html');
  for (const e of doc.querySelectorAll('button,script,style,[data-find-omitted]')) e.remove();
  // Claude rend #, ##, ### en H2, H3, H4. Une SUITE peut commencer directement par une scène.
  const shifted =
    !doc.querySelector('h1') &&
    ([...doc.querySelectorAll('h2')].some((e) => /^HISTOIRE\s*:/i.test(clean(e.textContent))) ||
      [...doc.querySelectorAll('h3')].some((e) => /^SC[ÈE]NE\s+\d+\s*[—–-]/i.test(clean(e.textContent))));
  // Les champs d'une fiche sont souvent réunis dans un paragraphe, séparés par des BR.
  for (const p of doc.querySelectorAll('p:has(br)')) {
    for (const br of p.querySelectorAll('br')) br.replaceWith('\u2028');
    const lines = p.textContent.split('\u2028').map((line) => {
      const part = doc.createElement('p');
      part.textContent = line;
      return part;
    });
    p.replaceWith(...lines);
  }
  const P: Package = { id: '', title: '', notes: [], meta: [], chars: [], bloc: null, scenes: [], others: [], end: false };
  let mode = '';
  let cur: Block | null = null;
  let want: 'img' | 'vid' | null = null;
  let seenH1 = false;
  const T = (e: Element) => (e.textContent ?? '').replace(/\s+/g, ' ').trim();
  const isCharTitle = (t: string) => /\s[—–]\s/.test(t);
  const addChar = (t: string): Char => {
    const [name, ...rest] = t.split(/\s[—–]\s/);
    const c: Char = { kind: 'char', name: clean(name), desc: rest.join(' — '), voice: '', tag: '', note: '', lines: [], sheet: '' };
    P.chars = P.chars.filter((x) => norm(x.name) !== norm(c.name));
    P.chars.push(c);
    return c;
  };
  // Fiche personnage sans le titre « PERSONNAGES DE RÉFÉRENCE » au-dessus : on la reconnaît à sa ligne PLANCHE DE RÉFÉRENCE
  const promote = (o: Block | null): Block | null => {
    if (o?.kind !== 'other' || !isCharTitle(o.title) || o.prompts.length) return o;
    P.others = P.others.filter((x) => x !== o);
    mode = 'chars';
    return addChar(o.title);
  };
  for (const e of doc.querySelectorAll('h1,h2,h3,h4,p,pre')) {
    const tag = shifted && /^H[234]$/.test(e.tagName) ? `H${Number(e.tagName[1]) - 1}` : e.tagName;
    if (tag === 'H4') continue;
    // Un ancien message peut déjà contenir [SUITE]. Seul le dernier repère compte.
    if (T(e)) P.continuation = tag === 'P' && /^\[SUITE\]$/i.test(T(e));
    if (P.continuation) continue;
    if (tag === 'PRE') {
      const t = (e.textContent ?? '').replace(/^\n/, '').replace(/\s+$/, '');
      if (!cur || !t) continue;
      if (cur.kind === 'char') {
        if (!cur.sheet) cur.sheet = t;
      } else if (cur.kind === 'bloc') cur.text = t;
      else if (cur.kind === 'scene') {
        if (want === 'vid' || (cur.img && want !== 'img')) {
          if (!cur.vid) cur.vid = t;
          else cur.extra.push(t);
        } else cur.img = t;
        want = null;
      } else cur.prompts.push(t);
      continue;
    }
    const t = T(e);
    if (!t) continue;
    if (tag === 'H1') {
      P.title = clean(t.replace(/^.*?HISTOIRE\s*:\s*/i, '')) || clean(t);
      seenH1 = true;
      cur = null;
      mode = 'meta';
      continue;
    }
    if (tag === 'H2') {
      want = null;
      const sc = t.match(/SC[ÈE]NE\s+(\d+)\s*[—–-]\s*(.*?)\s*[—–-]\s*(\d+)\s*s/i);
      if (sc && !/SEUL BLOC/i.test(t)) {
        const s: Scene = {
          kind: 'scene',
          n: +sc[1],
          title: clean(sc[2]),
          dur: +sc[3],
          refs: '',
          cont: '',
          durText: '',
          change: '',
          inv: '',
          att: '',
          img: '',
          vid: '',
          vidLabel: '',
          extra: [],
        };
        P.scenes = P.scenes.filter((x) => x.n !== s.n);
        P.scenes.push(s);
        cur = s;
        mode = 'scene';
      } else if (/SEUL BLOC/i.test(t)) {
        const b: Bloc = { kind: 'bloc', title: clean(t), lines: [], text: '' };
        P.bloc = b;
        cur = b;
        mode = 'bloc';
      } else if (/^\W*PERSONNAGES\b/i.test(t) || /PERSONNAGES DE R/i.test(t)) {
        mode = 'chars';
        cur = null;
      } else if (mode === 'chars' && isCharTitle(t)) cur = addChar(t);
      else {
        const o: Other = { kind: 'other', title: clean(t), lines: [], prompts: [] };
        P.others.push(o);
        cur = o;
        mode = 'other';
      }
      continue;
    }
    if (FIN_RE.test(t)) {
      P.end = true;
      continue;
    }
    if (/PLANCHE DE R/i.test(t)) cur = promote(cur);
    if (tag === 'H3') {
      if (cur && cur.kind === 'char' && /PLANCHE DE R/i.test(t)) {
        cur.note = after(t);
        continue;
      }
      if (cur && cur.kind === 'scene') {
        if (/PROMPT IMAGE/i.test(t)) want = 'img';
        else if (/version/i.test(t)) {
          want = 'vid';
          if (!cur.vidLabel) cur.vidLabel = clean(t);
        }
      } else if (seenH1 && cur) cur.lines.push(clean(t));
      continue;
    }
    if (!seenH1) {
      P.notes.push(t);
      continue;
    }
    if (!cur) {
      if (mode === 'meta') P.meta.push(t);
      continue;
    }
    if (cur.kind === 'scene') {
      if (/^Raccord\s*:/i.test(t)) {
        const parts = after(t)
          .split('|')
          .map((s) => s.trim());
        const [nom, debut, fin] = parts;
        if (
          parts.length === 3 &&
          parts.every(Boolean) &&
          norm(nom) &&
          norm(debut) &&
          norm(fin) &&
          !cur.raccords?.some((r) => norm(r.nom) === norm(nom))
        ) {
          cur.raccords ??= [];
          cur.raccords.push({ nom, debut, fin });
        }
      } else if (/R[ée]f[ée]rences/i.test(t)) cur.refs = after(t);
      else if (/Continuit/i.test(t)) cur.cont = after(t);
      else if (/Dur[ée]e/i.test(t)) cur.durText = after(t);
      else if (/Ce qui change/i.test(t)) cur.change = after(t);
      else if (/Inventaire/i.test(t)) cur.inv = after(t);
      else if (/Attache/i.test(t)) cur.att = after(t);
    } else if (cur.kind === 'char') {
      if (/^\W*\s*Voix/i.test(t)) cur.voice = after(t);
      else if (/^Interprétation\s*:/i.test(t)) cur.jeu = after(t);
      else if (/^Univers du personnage\s*:/i.test(t)) cur.univers = after(t);
      else if (/tiquette Grok/i.test(t)) cur.tag = after(t);
      else if (/PLANCHE DE R/i.test(t)) cur.note = after(t);
      else cur.lines.push(t);
    } else cur.lines.push(t);
  }
  const camera = lireCamera(P.meta);
  if (camera) P.camera = camera;
  const serie = lireSerie(P.meta);
  if (Object.keys(serie).length) P.serie = serie;
  if (P.bloc) P.bloc.items = splitBloc(P.bloc.text);
  P.others = P.others.filter((o) => o.prompts.length);
  P.scenes.sort((a, b) => a.n - b.n);
  P.id = `p-${norm(P.title || 'sans titre')
    .toLowerCase()
    .replace(/ /g, '-')
    .slice(0, 80)}`;
  return P;
}

// Contrôler les durées que la production utilisera, jamais la seule promesse de l'en-tête.
export function ecartDuree(p: Package, cible?: number) {
  if (cible === undefined) return '';
  const incorrecte = p.scenes.find((s) => ![6, 10, 15].includes(s.dur));
  if (incorrecte) return 'Scène ' + incorrecte.n + ' de ' + incorrecte.dur + ' s. Prévois des scènes de 6, 10 ou 15 s.';
  const total = p.scenes.reduce((n, s) => n + s.dur, 0);
  return total === cible ? '' : 'Le scénario dure ' + total + ' s pour une cible de ' + cible + ' s.';
}

/* Nombre de scènes annoncé dans l'en-tête (« Scènes : 10 — … »), 0 s'il n'y en a pas */
export function expectedScenes(p: Pick<Package, 'meta'>): number {
  for (const m of p.meta || []) {
    if (Object.values(champsSerie).includes(m.split(':', 1)[0].trim())) continue;
    const x = String(m).match(/(\d+)\s*sc[èe]nes|sc[èe]nes?\s*:\s*(\d+)/i);
    if (x) return +(x[1] || x[2]);
  }
  return 0;
}

/* Package fini : scènes 1..N toutes complètes (image + vidéo), nombre annoncé atteint, et une fin visible :
   la ligne [FIN DU PACKAGE], la miniature (qui suit toutes les scènes) ou l'ancien UN SEUL BLOC. */
export function packageComplete(p: Package): boolean {
  if (p.continuation || !p.scenes.length || !p.scenes.every((s) => s.img && s.vid)) return false;
  if (p.scenes.some((s, i) => s.n !== i + 1)) return false;
  const n = expectedScenes(p);
  if (n && p.scenes.length < n) return false;
  return !!(p.end || p.bloc?.text || p.others.some((o) => /MINIATURE/i.test(o.title)));
}

function splitBloc(text: string): BlocItem[] {
  const hs = [...text.matchAll(/^PROMPT\s+(\d+)\s*\/\s*(\d+)\s*[—–-]\s*(.+)$/gm)];
  return hs.map((m, i) => {
    const head = m[3];
    const body = text.slice(m.index, i + 1 < hs.length ? hs[i + 1].index : text.length).trim();
    const pl = head.match(/PLANCHE DE R\S+\s*[—–-]\s*(.+?)\s*[—–-]\s*R[ÉE]F/i);
    const sc = head.match(/^SC[ÈE]NE\s+(\d+)/i);
    let key: string;
    let label: string;
    if (pl) {
      key = `char:${norm(pl[1])}`;
      label = `Planche · ${cap(pl[1])}`;
    } else if (sc) {
      key = `scene:${sc[1]}`;
      label = `Scène ${sc[1]}`;
    } else if (/MINIATURE/i.test(head)) {
      key = 'mini';
      label = 'Miniature';
    } else {
      key = `bloc:${m[1]}`;
      label = `Prompt ${m[1]}`;
    }
    return { n: +m[1], key, label, body };
  });
}

/* Markdown (package .md) -> HTML minimal, pour le même lecteur */
export function mdToHtml(md: string): string {
  const e = (s: string) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const strip = (s: string) =>
    s
      .replace(/^\s*(?:[-*+]\s+|>\s?|\d+\.\s+(?=\S))?/, (m) => (/\d/.test(m) ? m : ''))
      .replace(/\*\*|__|`/g, '')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
  const out: string[] = [];
  let fence: string | null = null;
  let buf: string[] = [];
  for (const line of String(md).replace(/\r\n?/g, '\n').split('\n')) {
    if (fence !== null) {
      if (/^\s*(```|~~~)\s*$/.test(line)) {
        out.push(`<pre>${e(buf.join('\n'))}</pre>`);
        fence = null;
        buf = [];
      } else buf.push(line);
      continue;
    }
    if (/^\s*(```|~~~)/.test(line)) {
      fence = '';
      continue;
    }
    const h = line.match(/^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/);
    if (h) {
      const n = Math.min(h[1].length, 3);
      out.push(`<h${n}>${e(strip(h[2]))}</h${n}>`);
      continue;
    }
    if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line) || !line.trim()) continue;
    out.push(`<p>${e(strip(line))}</p>`);
  }
  if (fence !== null && buf.length) out.push(`<pre>${e(buf.join('\n'))}</pre>`);
  return out.join('\n');
}
export const looksMd = (s: string) => !/<(h[1-3]|pre)\b/i.test(s) && /^\s{0,3}#{1,3}\s+\S/m.test(s);

// Lire le prompt courant, y compris après correction ou import d'un ancien film.
// L'absence de répliques ne suffit jamais à déclarer une scène muette.
export function direction(vid: string, lines = repliques(vid)) {
  const match = vid.match(/^[ \t]*R[ÉE]ALISATION[ \t]*:[ \t]*(ACTION|[ÉE]MOTION)[ \t]+(MUETTE|PARL[ÉE]E)[ \t]*$/im);
  const mode = !match ? 'dialogue' : /^action$/i.test(match[1]) ? 'action' : 'emotion';
  const requested = match?.[2].toUpperCase() === 'MUETTE';
  const conflict = requested && lines.length > 0;
  const disciplines = [...vid.matchAll(/^[ \t]*DISCIPLINE[ \t]*:[ \t]*(\w+)[ \t]*$/gim)];
  const tag = disciplines[0]?.[1].toLowerCase();
  const discipline =
    mode === 'action' && disciplines.length === 1 && /^(patinage|danse|gymnastique|football|course|combat)$/.test(tag) ? tag : undefined;
  return { mode, discipline, silent: requested && !conflict, conflict, prompt: conflict && match ? vid.replace(match[0], '') : vid };
}

/* ---------- sous-titres ---------- */
/* Répliques dites dans un prompt vidéo (« RÉPLIQUE n — ÉTIQUETTE (…) : "texte" »),
   sans les indications de jeu entre parenthèses : le SRT est incrusté dans le film. */
export const dialoguePattern = /R[ÉE]PLIQUE\s+\d+\s*[—–-][^:]*:\s*["“«]\s*([\s\S]+?)\s*["”»]\s*$/gm;
export function repliques(vid: string): string[] {
  return [...String(vid || '').matchAll(dialoguePattern)]
    .map((m) =>
      m[1]
        .replace(/\([^)]*\)/g, ' ')
        .replace(/\s+/g, ' ')
        .replace(/\s+([.,])/g, '$1')
        .trim(),
    )
    .filter(Boolean);
}
export function srtTime(s: number): string {
  const p2 = (n: number) => String(n).padStart(2, '0');
  const ms = Math.round(s * 1000);
  const h = Math.floor(ms / 3600000);
  const m = Math.floor(ms / 60000) % 60;
  const se = Math.floor(ms / 1000) % 60;
  return `${p2(h)}:${p2(m)}:${p2(se)},${String(ms % 1000).padStart(3, '0')}`;
}
/* Une scène = une vidéo de s.dur secondes mises bout à bout : ses répliques se partagent sa durée
   (0,2 s de marge de chaque côté) au prorata de leur nombre de mots. */
export interface Cue {
  start: number;
  end: number;
  text: string;
  /** Indice de la scène dans la liste (0 pour la première) */
  scene: number;
}
const phrases = (line: string) => line.split(/(?<=[.!?…])\s+(?=[\p{L}\d])/u);

// Les anciens films ont un repère par réplique. Le nombre de repères distingue
// une correction par phrase sans changer le scénario ni les sauvegardes.
export function subtitleLines(vid: string, count?: number) {
  const lines = repliques(vid);
  if (count === undefined || count === lines.length) return lines;
  const split = lines.flatMap(phrases);
  return split.length === count ? split : lines;
}
export function splitCues(cues: Cue[]) {
  return cues.flatMap((cue) => {
    const parts = phrases(cue.text);
    const step = (cue.end - cue.start) / parts.length;
    return parts.map((text, i) => ({
      ...cue,
      text,
      start: cue.start + i * step,
      end: i === parts.length - 1 ? cue.end : cue.start + (i + 1) * step,
    }));
  });
}
export function subtitleCues(scenes: Pick<Scene, 'vid' | 'dur' | 'timing'>[]): Cue[] {
  const cues: Cue[] = [];
  let t0 = 0;
  scenes.forEach((s, scene) => {
    const lines = subtitleLines(s.vid, s.timing?.length);
    const timing = s.timing && fits(s.timing, lines.length, s.dur) ? s.timing : undefined;
    const words = lines.map((l) => l.split(/\s+/).length);
    const tot = words.reduce((a, b) => a + b, 0) || 1;
    let t = t0 + 0.2;
    lines.forEach((text, k) => {
      const d = ((s.dur - 0.4) * words[k]) / tot;
      cues.push({ start: timing ? t0 + timing[k].start : t, end: timing ? t0 + timing[k].end : t + d, text, scene });
      t += d;
    });
    t0 += s.dur;
  });
  return cues;
}
/** SRT incrusté par le script de montage ; l'aperçu TikTok affiche les mêmes repères (subtitleCues) */
export function buildSrt(scenes: Pick<Scene, 'vid' | 'dur' | 'timing'>[]): string {
  return subtitleCues(scenes)
    .map((c, i) => `${i + 1}\n${srtTime(c.start)} --> ${srtTime(c.end)}\n${c.text}\n\n`)
    .join('');
}
/** Réplique affichée à l'instant t du film (secondes depuis le début), ou '' */
export const cueAt = (cues: Cue[], t: number) => cues.find((c) => t >= c.start && t < c.end)?.text || '';

/* ---------- aperçu avant import ---------- */
export type Preview = { ok: true; src: string; pkg: Package; complete: boolean; missing: string[] } | { ok: false; error: string };
/** Lit un texte collé ou déposé sans rien enregistrer : on montre ce qui sera importé, et pourquoi ça ne marche pas */
export function previewPackage(input: string): Preview {
  let src = String(input || '');
  if (src && looksMd(src)) src = mdToHtml(src);
  if (!src.trim() || !/<(h2|pre)/i.test(src))
    return {
      ok: false,
      error: 'Je ne trouve pas de scénario dans ce texte. Copie toute la page ou dépose le fichier du scénario.',
    };
  const pkg = parsePackage(src);
  if (!pkg.scenes.length)
    return { ok: false, error: 'Aucune scène trouvée. Vérifie que le texte contient les blocs « SCÈNE 1 », « SCÈNE 2 »…' };
  const missing = pkg.scenes.filter((s) => !s.img || !s.vid).map((s) => `scène ${s.n} sans ${!s.img ? 'prompt image' : 'prompt vidéo'}`);
  const n = expectedScenes(pkg);
  if (n && pkg.scenes.length < n) missing.push(`${n - pkg.scenes.length} scène(s) annoncée(s) mais absente(s)`);
  return { ok: true, src, pkg, complete: packageComplete(pkg), missing };
}

/** Le bloc « Moment » remplace le prompt complet. Les anciens prompts restent prioritaires jusqu’à une modification. */
export function thumbnailFields(pkg: Package, prompt: string, refs: string[]) {
  const moment = prompt.match(/^Moment\s*:\s*([\s\S]+)/i)?.[1]?.trim();
  const part =
    prompt.match(/Badge de partie.*?PARTIE\s+([1-9]\d*)/i)?.[1] ??
    pkg.meta.join('\n').match(/^Parties?\s*:\s*(?:Partie\s+)?([1-9]\d*)\b/im)?.[1] ??
    '';
  const title = prompt.match(/^Titre\s*:\s*«\s*(.+?)\s*»/im)?.[1] || pkg.title;
  const sheets = pkg.chars.map((c) => `char:${norm(c.name)}`);
  const named = pkg.others.find((o) => /MINIATURE/i.test(o.title))?.lines.find((l) => /Planches à joindre/i.test(l));
  const exact = after(named ?? '')
    .split(',')
    .map((name) => `char:${norm(name)}`)
    .filter((key) => sheets.includes(key));
  const matched = exact.length ? exact : refs.filter((key) => sheets.includes(key));
  return {
    useModel: !!moment,
    options: { title, part, moment: moment ?? '', refs: [...new Set(matched.length ? matched : sheets)].slice(0, 2) },
  };
}

/** Le numéro renvoie à la dernière liste de l’IA. Ne jamais renuméroter une réponse partielle. */
export function parseConcepts(text: string) {
  if (/^\s*(?:#{1,3}[^\n]*?(?:HISTOIRE\s*:|SC[ÈE]NE\s+\d+\b)|\[FIN DU PACKAGE\])/im.test(text)) return [];
  const choices = Array.from(
    text.matchAll(/^[ \t]*(?:#{1,6}[ \t]*)?(?:\*\*)?(?:concept|piste)[ \t]+(\d+)[ \t]*[—–:.-][ \t]*(.+)$/gim),
    ([, n, title]) => ({ n: Number(n), title: title.replace(/\*\*/g, '').trim() }),
  );
  return choices.length === 3 && choices.every((c, i) => c.n === i + 1 && c.title) ? choices : [];
}
// Les anciens scénarios sans rythme conservent leurs seuils historiques.
export function rythmeParle(vid: string, nombre: number) {
  const lignes = vid.match(/^\s*RYTHME\s*:[^\n]*/gim);
  const ancien = vid.match(/^Interprétation\s*:.*?débit\s+(posé|naturel|vif)(?=\s|[.,]|$)/im)?.[1];
  if (!lignes && !ancien) return;
  const match = lignes?.[0]
    .trim()
    .match(/^RYTHME\s*:\s*([^|]+)\|\s*geste\s+(\d+(?:[.,]\d+)?)\s*s\s*\|\s*silence\s+(\d+(?:[.,]\d+)?)\s*s$/i);
  if (lignes && (lignes.length !== 1 || !match)) return null;
  const secondes = (s = '0') => Number(s.replace(',', '.'));
  const debits = (match?.[1] ?? ancien ?? '').split(',').map((d) => d.toLowerCase().trim());
  if ((debits.length !== 1 && debits.length !== nombre) || debits.some((d) => !['posé', 'naturel', 'vif'].includes(d))) return null;
  return { debits, reserve: secondes(match?.[2]) + secondes(match?.[3]) };
}

export interface SonScene {
  lieu: string;
  effet: string;
  pause: string;
}
const ligneSon = /^[ \t]*SON[ \t]*:[^\n]*/gim;
export function lireSon(vid: string): SonScene | undefined {
  const lignes = vid.match(ligneSon);
  if (lignes?.length !== 1) return;
  const parties = lignes[0]
    .slice(lignes[0].indexOf(':') + 1)
    .split('|')
    .map((s) => s.trim());
  if (parties.length !== 3 || parties.some((s) => !s)) return;
  return { lieu: parties[0], effet: parties[1], pause: parties[2] };
}
const audioGenerique = /^[ \t]*AUDIO[ \t]*:[^\n]*/gim;
export function reglerSon(vid: string, son: SonScene) {
  const champs = [son.lieu, son.effet, son.pause].map((s) => s.trim());
  if (champs.some((s) => !s || /[|\r\n]/.test(s))) return;
  const ligne = 'SON : ' + champs.join(' | ');
  const suite = vid.replace(ligneSon, '').replace(audioGenerique, '').trim();
  const apres = ligne + '\n' + suite;
  if (JSON.stringify(repliques(apres)) !== JSON.stringify(repliques(vid))) return;
  return apres;
}
// Un ancien gabarit AUDIO peut interdire précisément le bruitage choisi.
export function sonPourGrok(vid: string) {
  const son = lireSon(vid);
  if (!son) return vid;
  return vid
    .replace(audioGenerique, '')
    .replace(
      ligneSon,
      () => 'SON : ambiance du lieu — ' + son.lieu + ' | bruitage synchronisé — ' + son.effet + ' | silence — ' + son.pause,
    );
}

export interface PhaseGeste {
  debut: number;
  fin: number;
  texte: string;
}
interface Posture {
  nom: string;
  debut: string;
  fin: string;
}
export interface Mouvement {
  phases: PhaseGeste[];
  postures: Posture[];
  source?: number;
  erreur?: string;
}
export const ligneGeste = /^[ \t]*(POSTURE|PHASE)[ \t]*:[ \t]*(.*)$/gim;

// Relire le prompt courant après une correction. Le temps local est en dixièmes de seconde.
export function mouvements(scenes: Scene[]) {
  const plans: Mouvement[] = [];
  for (const [i, s] of scenes.entries()) {
    const m: Mouvement = { phases: [], postures: [] };
    plans.push(m);
    const lignes = [...s.vid.matchAll(ligneGeste)];
    // Les anciens scénarios peuvent décrire librement une posture sans le séparateur.
    if (!lignes.some(([, , v]) => v.includes('|'))) continue;
    const ancien = scenes[i - 1];
    const acteurs = s.refs.split('+')[0].split(',').map(norm);
    for (const [, type, valeur] of lignes) {
      if (type.toUpperCase() === 'POSTURE') {
        const [nom, debut, fin, extra] = valeur.split('|').map((v) => v.trim());
        const cle = norm(nom);
        if (
          !cle ||
          !debut ||
          !fin ||
          extra !== undefined ||
          acteurs.filter((a) => a === cle).length !== 1 ||
          m.postures.some((p) => norm(p.nom) === cle) ||
          /^suite$/i.test(fin)
        ) {
          m.erreur = 'Vérifie le nom, la posture de départ et celle d’arrivée de chaque personnage.';
          break;
        }
        let depart = debut;
        if (/^suite$/i.test(debut)) {
          const precedent = plans[i - 1];
          const pose = precedent?.postures.find((p) => norm(p.nom) === cle);
          if (!pose || precedent.erreur || /\b(NOUVEAU DECOR|ELLIPSE)\b/.test(norm(s.cont))) {
            m.erreur = 'Raccord impossible pour ' + nom + '. Précise sa posture de départ dans le scénario.';
            break;
          }
          m.source = ancien.n;
          depart = pose.fin;
        }
        m.postures.push({ nom, debut: depart, fin });
      } else {
        const match = valeur.trim().match(/^(\d+(?:[.,]\d)?)\s*[-–—]\s*(\d+(?:[.,]\d)?)\s*s\s*\|\s*([^|]+)$/i);
        const debut = Number(match?.[1].replace(',', '.'));
        const fin = Number(match?.[2].replace(',', '.'));
        if (!match || debut !== (m.phases.at(-1)?.fin ?? 0) || fin <= debut || fin > s.dur) {
          m.erreur = 'Vérifie les temps du geste. Les phases doivent se suivre de 0 à ' + s.dur + ' s sans se chevaucher.';
          break;
        }
        m.phases.push({ debut, fin, texte: match[3].trim() });
      }
    }
    if (!m.erreur && !m.postures.length) m.erreur = 'Précise les postures de départ et d’arrivée dans le scénario.';
    if (!m.erreur && (m.phases.length || direction(s.vid).mode === 'action') && (m.phases.length < 3 || m.phases.at(-1)?.fin !== s.dur))
      m.erreur = 'Prévois au moins trois phases couvrant les ' + s.dur + ' s de la scène.';
    if (m.erreur) plans[i] = { phases: [], postures: [], erreur: m.erreur };
  }
  return plans;
}
