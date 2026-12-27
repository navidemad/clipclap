import { type Camera, lireCamera } from './camera';
import type { Genre } from './couleurs';
import type { Bornes } from './coupe';
import { PLANCHES_MAX, PROPOSITIONS_MAX } from './thumbnail';
import { fits, repartirVoix, type Timing } from './timing';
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
  /** Couleur dominante donnée par l'IA, « #rrggbb ». Absente des films écrits avant elle. */
  couleur?: string;
  note: string;
  lines: string[];
  sheet: string;
}
export interface Scene {
  timing?: Timing[];
  /** Passages parlés mesurés dans la vidéo reçue */
  voix?: Timing[];
  /** Images gardées de la prise. Présent seulement si le film coupe ses blancs : `dur`, `voix` et `timing` en tiennent compte. */
  coupe?: Bornes;
  kind: 'scene';
  n: number;
  title: string;
  dur: number;
  refs: string;
  cont: string;
  durText: string;
  change: string;
  raccords?: { principal?: true; nom: string; debut: string; fin: string }[];
  inv: string;
  att: string;
  img: string;
  vid: string;
  vidLabel: string;
  realisation?: string;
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
  const lireFiche = (c: Char, t: string) => {
    const couleur = t.match(/^\W*Couleur dominante\s*:.*?(#[0-9a-f]{6})\b/i)?.[1];
    if (/^\W*\s*Voix/i.test(t)) c.voice = after(t);
    else if (/^Interprétation\s*:/i.test(t)) c.jeu = after(t);
    else if (/^Univers du personnage\s*:/i.test(t)) c.univers = after(t);
    // « Étiquette Grok » : packages écrits avant le choix du générateur vidéo.
    else if (/tiquette (?:vid[ée]o|Grok)/i.test(t)) c.tag = after(t);
    else if (/PLANCHE DE R/i.test(t)) c.note = after(t);
    else if (couleur) c.couleur = couleur.toLowerCase();
    else c.lines.push(t);
  };
  // Fiche personnage sans le titre « PERSONNAGES DE RÉFÉRENCE » au-dessus : on la reconnaît à sa ligne PLANCHE DE RÉFÉRENCE
  const promote = (o: Block | null): Block | null => {
    if (o?.kind !== 'other' || !isCharTitle(o.title) || o.prompts.length) return o;
    P.others = P.others.filter((x) => x !== o);
    mode = 'chars';
    const c = addChar(o.title);
    // Ses lignes déjà lues étaient rangées comme du texte libre.
    for (const t of o.lines) lireFiche(c, t);
    return c;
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
      if (want === 'vid' && !cur.vid && /^R[ÉE]ALISATION\s*:/i.test(t)) cur.realisation = t;
      else if (/^Raccord(?:\s+principal)?\s*:/i.test(t)) {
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
          const principal = /^Raccord\s+principal\s*:/i.test(t) && !cur.raccords.some((r) => r.principal);
          cur.raccords.push({ nom, debut, fin, ...(principal && { principal: true as const }) });
        }
      } else if (/R[ée]f[ée]rences/i.test(t)) cur.refs = after(t);
      else if (/Continuit/i.test(t)) cur.cont = after(t);
      else if (/Dur[ée]e/i.test(t)) cur.durText = after(t);
      else if (/Ce qui change/i.test(t)) cur.change = after(t);
      else if (/Inventaire/i.test(t)) cur.inv = after(t);
      else if (/Attache/i.test(t)) cur.att = after(t);
    } else if (cur.kind === 'char') {
      lireFiche(cur, t);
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

const erreurCompact = 'Scénario compact incomplet. Demande à l’IA de reprendre les planches et les images avec leurs consignes complètes.';
const marqueur = /\[\[|\]\]|\[(?:IMAGE|FICHE)\]/i;

// Lire uniquement les trois blocs fixes du guide livré, jamais le brief ou le texte de l’IA.
function suffixes(guide: string) {
  const lignes = guide.split(/\r?\n/);
  const bloc = (titre: string) => {
    const debut = (s: string) => s.startsWith(`**${titre}**`);
    const i = lignes.findIndex(debut);
    let j = i + 1;
    while (j < lignes.length && (!lignes[j] || /^\(.*\)$/.test(lignes[j]))) j++;
    const texte = lignes[j + 1];
    if (
      i < 0 ||
      lignes.findLastIndex(debut) !== i ||
      lignes[j] !== '```' ||
      !texte?.trim() ||
      marqueur.test(texte) ||
      lignes[j + 2] !== '```'
    )
      throw new Error('Les consignes du scénario sont illisibles. Réinstalle ClipClap.');
    return texte;
  };
  const cadre = bloc('VERROU DE CADRAGE');
  const scene = bloc('DIRECTIVE DE STYLE DE SCÈNE');
  const fiche = bloc('DIRECTIVE DE STYLE PLANCHE');
  return { IMAGE: cadre + ' ' + scene, FICHE: fiche, fixes: [cadre, scene, fiche] };
}

/** Seulement à réception d’un tour de production. Ne jamais réinterpréter un ancien film avec le guide du jour. */
export function developperPackage(md: string, guide: string, suiteCompacte = false): string {
  if (!suiteCompacte && !marqueur.test(md)) return md;
  const textes = suffixes(guide);
  const lignes = md.split(/\r\n?|\n/);
  let attendu: 'IMAGE' | 'FICHE' | undefined;
  let cible: typeof attendu;
  let debut = -1;
  for (const [i, ligne] of lignes.entries()) {
    if (debut >= 0) {
      if (!/^\s*(```|~~~)\s*$/.test(ligne)) continue;
      const contenu = lignes.slice(debut, i).join('\n').trimEnd();
      if (cible) {
        const fin = `[[${cible}]]`;
        const corps = contenu.slice(0, -fin.length);
        if (
          !contenu.endsWith(fin) ||
          !corps.trim() ||
          !/\s$/.test(corps) ||
          marqueur.test(corps) ||
          textes.fixes.some((fixe) => corps.includes(fixe))
        )
          throw new Error(erreurCompact);
      } else if (marqueur.test(contenu)) throw new Error(erreurCompact);
      debut = -1;
      attendu = undefined;
      cible = undefined;
      continue;
    }
    if (marqueur.test(ligne)) throw new Error(erreurCompact);
    if (/^\s*(```|~~~)/.test(ligne)) {
      if (attendu === 'IMAGE' && !cible) throw new Error(erreurCompact);
      debut = i + 1;
      continue;
    }
    if (!ligne.trim()) continue;
    if (cible) throw new Error(erreurCompact);
    if (/^\s*##\s/.test(ligne)) {
      if (/SC[ÈE]NE\s+\d+\s*[—–-]/i.test(ligne)) attendu = 'IMAGE';
      else attendu = /\s[—–]\s/.test(ligne) ? 'FICHE' : undefined;
    }
    if (attendu === 'IMAGE' && /^\s*###\s+[^\p{L}]*PROMPT IMAGE\b/iu.test(ligne)) cible = 'IMAGE';
    if (attendu === 'FICHE' && /^[^\p{L}]*PLANCHE DE R[ÉE]F[ÉE]RENCE\b/iu.test(ligne)) cible = 'FICHE';
  }
  if (cible || (debut >= 0 && lignes.slice(debut).some((ligne) => marqueur.test(ligne)))) throw new Error(erreurCompact);
  // Remplacer dans le texte original pour conserver même les espaces et les fins de ligne.
  return md.replace(/\[\[(IMAGE|FICHE)\]\]/g, (_, nom: 'IMAGE' | 'FICHE') => textes[nom]);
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
export function direction(
  scene: string | Pick<Scene, 'vid' | 'realisation'>,
  lines = repliques(typeof scene === 'string' ? scene : scene.vid),
) {
  // Les anciens films portent encore la ligne RÉALISATION dans le bloc vidéo.
  const indication = typeof scene === 'string' ? scene : (scene.realisation ?? scene.vid);
  const match = indication.match(/^[ \t]*R[ÉE]ALISATION[ \t]*:[ \t]*(ACTION|[ÉE]MOTION)[ \t]+(MUETTE|PARL[ÉE]E)[ \t]*$/im);
  const mode = !match ? 'dialogue' : /^action$/i.test(match[1]) ? 'action' : 'emotion';
  const requested = match?.[2].toUpperCase() === 'MUETTE';
  const conflict = requested && lines.length > 0;
  return { mode, silent: requested && !conflict, conflict };
}

/* ---------- sous-titres ---------- */
/* Répliques dites dans un prompt vidéo (« RÉPLIQUE n — ÉTIQUETTE (…) : "texte" »),
   sans les indications de jeu entre parenthèses : le SRT est incrusté dans le film. */
export const dialoguePattern = /R[ÉE]PLIQUE\s+\d+\s*[—–-][^:]*:\s*["“«]\s*([\s\S]+?)\s*["”»]\s*$/gm;
/** Répliques avec l'étiquette de celui qui parle, telle qu'écrite dans le prompt */
function repliquesDites(vid: string) {
  return [...String(vid || '').matchAll(dialoguePattern)]
    .map((m) => ({
      qui: etiquette(m[0]),
      text: m[1]
        .replace(/\([^)]*\)/g, ' ')
        .replace(/\s+/g, ' ')
        .replace(/\s+([.,])/g, '$1')
        .trim(),
    }))
    .filter((r) => r.text);
}
export const repliques = (vid: string): string[] => repliquesDites(vid).map((r) => r.text);
/** « RÉPLIQUE 1 — LA FILLE (à voix basse) : … » → « LA FILLE » */
export const etiquette = (replique: string) =>
  norm(replique.slice(0, replique.indexOf(':')).split(/[—–-]/).slice(1).join('-').split('(')[0]);
/** Personnage désigné par une étiquette, sauf si plusieurs lui correspondent */
export function parlant(qui: string, chars: Char[]) {
  const trouves = chars.filter((c) => qui && (norm(c.tag) === qui || norm(c.name) === qui));
  return trouves.length === 1 ? trouves[0] : undefined;
}
/** Genre écrit dans la fiche : la fin de son titre, sinon sa voix, sinon son étiquette. Un texte qui cite les deux ne dit rien. */
export function genreDe({ desc, voice, tag }: Pick<Char, 'desc' | 'voice' | 'tag'>): Genre | undefined {
  for (const texte of [desc.split(',').at(-1), voice, tag]) {
    const mots = norm(texte).split(' ');
    const femme = mots.some((m) => /^(FEMME|FILLE|FILLETTE|FEMININE?)$/.test(m));
    const homme = mots.some((m) => /^(HOMME|GARCON|MASCULINE?)$/.test(m));
    if (femme !== homme) return femme ? 'femme' : 'homme';
  }
  return undefined;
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
   (0,2 s de marge de chaque côté) au prorata de leur nombre de mots. Dès que la vidéo est reçue, ce partage
   ne porte que sur les passages parlés. Les temps enregistrés passent avant toute estimation. */
export interface Cue {
  start: number;
  end: number;
  text: string;
  /** Indice de la scène dans la liste (0 pour la première) */
  scene: number;
  /** Étiquette du personnage qui parle */
  qui: string;
}
const phrases = (line: string) => line.split(/(?<=[.!?…])\s+(?=[\p{L}\d])/u);

// Les anciens films ont un repère par réplique. Le nombre de repères distingue
// une correction par phrase sans changer le scénario ni les sauvegardes.
function lignesDites(vid: string, count?: number) {
  const lines = repliquesDites(vid);
  if (count === undefined || count === lines.length) return lines;
  const split = lines.flatMap(({ qui, text }) => phrases(text).map((text) => ({ qui, text })));
  return split.length === count ? split : lines;
}
export const subtitleLines = (vid: string, count?: number) => lignesDites(vid, count).map((l) => l.text);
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
export function subtitleCues(scenes: Pick<Scene, 'vid' | 'dur' | 'timing' | 'voix'>[]): Cue[] {
  const cues: Cue[] = [];
  let t0 = 0;
  scenes.forEach((s, scene) => {
    const dites = lignesDites(s.vid, s.timing?.length);
    const lines = dites.map((l) => l.text);
    const timing = s.timing && fits(s.timing, lines.length, s.dur) ? s.timing : s.voix && repartirVoix(lines, s.voix, s.dur);
    const words = lines.map((l) => l.split(/\s+/).length);
    const tot = words.reduce((a, b) => a + b, 0) || 1;
    let t = t0 + 0.2;
    dites.forEach(({ text, qui }, k) => {
      const d = ((s.dur - 0.4) * words[k]) / tot;
      cues.push({ start: timing ? t0 + timing[k].start : t, end: timing ? t0 + timing[k].end : t + d, text, scene, qui });
      t += d;
    });
    t0 += s.dur;
  });
  return cues;
}
/** SRT incrusté par le script de montage ; l'aperçu TikTok affiche les mêmes repères (subtitleCues) */
export function buildSrt(scenes: Pick<Scene, 'vid' | 'dur' | 'timing' | 'voix'>[]): string {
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
  if (/\[\[(?:IMAGE|FICHE)\]\]/i.test(src)) return { ok: false, error: erreurCompact };
  const pkg = parsePackage(src);
  if (!pkg.scenes.length)
    return { ok: false, error: 'Aucune scène trouvée. Vérifie que le texte contient les blocs « SCÈNE 1 », « SCÈNE 2 »…' };
  const missing = pkg.scenes.filter((s) => !s.img || !s.vid).map((s) => `scène ${s.n} sans ${!s.img ? 'prompt image' : 'prompt vidéo'}`);
  const n = expectedScenes(pkg);
  if (n && pkg.scenes.length < n) missing.push(`${n - pkg.scenes.length} scène(s) annoncée(s) mais absente(s)`);
  return { ok: true, src, pkg, complete: packageComplete(pkg), missing };
}

/** Le bloc « Moment, Affiche 1 à 3 » remplace le prompt complet. Un ancien bloc n’a que « Moment ».
    Les anciens prompts restent prioritaires jusqu’à une modification. */
export function thumbnailFields(pkg: Package, prompt: string, refs: string[]) {
  const lignes = /^\s*(?:Moment|Affiche(?:[ \t]+\d)?)\s*:/i.test(prompt)
    ? [
        ...prompt.matchAll(
          /(?:^|\n)[ \t]*(Moment|Affiche)(?:[ \t]+\d)?\s*:\s*([\s\S]+?)(?=\n[ \t]*(?:Moment|Affiche(?:[ \t]+\d)?)\s*:|$)/gi,
        ),
      ]
    : [];
  const champs = (nom: string) => lignes.flatMap(([, cle, texte]) => (cle.toLowerCase() === nom && texte.trim() ? [texte.trim()] : []));
  const [moment] = champs('moment');
  const idees = champs('affiche').slice(0, PROPOSITIONS_MAX);
  // Une affiche porte un seul numéro. Le scénario en donne parfois deux (« Partie 2 sur 3 », « Épisode : 1 ») : le plus avancé est le bon.
  const partie = pkg.meta.join('\n').match(/^Parties?\s*:\s*(?:Partie\s+)?([1-9]\d*)\b/im)?.[1];
  const numero = Math.max(Number(partie ?? 0), pkg.serie?.episode ?? 0);
  const part = prompt.match(/Badge de partie.*?PARTIE\s+([1-9]\d*)/i)?.[1] ?? (numero ? String(numero) : '');
  // Les abonnés reconnaissent la série à son nom, le même sur chaque affiche. Le titre de l’histoire change à chaque épisode.
  const title = pkg.serie?.nom || prompt.match(/^Titre\s*:\s*«\s*(.+?)\s*»/im)?.[1] || pkg.title;
  const sheets = pkg.chars.map((c) => `char:${norm(c.name)}`);
  const named = pkg.others.find((o) => /MINIATURE/i.test(o.title))?.lines.find((l) => /Planches à joindre/i.test(l));
  const exact = after(named ?? '')
    .split(',')
    .map((name) => `char:${norm(name)}`)
    .filter((key) => sheets.includes(key));
  const matched = exact.length ? exact : refs.filter((key) => sheets.includes(key));
  return {
    useModel: !!moment,
    /** Une affiche à dessiner par idée. Le premier épisode en propose plusieurs. */
    idees,
    options: {
      title,
      part,
      moment: moment ?? '',
      ...(idees[0] && { idee: idees[0] }),
      refs: matched.length ? [...new Set(matched)].slice(0, PLANCHES_MAX) : sheets.slice(0, 2),
    },
  };
}

/** Le numéro renvoie à la dernière liste de l’IA. Ne jamais renuméroter une réponse partielle. */
const titreConcept = /^[ \t]*(?:#{1,6}[ \t]*)?(?:\*\*)?(?:concept|piste)[ \t]+(\d+)[ \t]*[—–:.-][ \t]*(.+)$/gim;
export function parseConcepts(text: string) {
  if (/^\s*(?:#{1,3}[^\n]*?(?:HISTOIRE\s*:|SC[ÈE]NE\s+\d+\b)|\[FIN DU PACKAGE\])/im.test(text)) return [];
  const choices = Array.from(text.matchAll(titreConcept), ([, n, title]) => ({ n: Number(n), title: title.replace(/\*\*/g, '').trim() }));
  return choices.length === 3 && choices.every((c, i) => c.n === i + 1 && c.title) ? choices : [];
}
/** La réponse coupée à chaque titre de concept, pour poser son bouton à côté. La recommandation finale suit le dernier. */
export function decouperConcepts(text: string) {
  const choix = parseConcepts(text);
  if (!choix.length) return;
  const debuts = [...text.matchAll(titreConcept)].map((m) => m.index);
  return {
    avant: text.slice(0, debuts[0]).trim(),
    concepts: choix.map((c, i) => ({ ...c, texte: text.slice(debuts[i], debuts[i + 1]).trim() })),
  };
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
