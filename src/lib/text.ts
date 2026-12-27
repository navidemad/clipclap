export function elapsed(since: number, now: number) {
  const s = Math.max(0, Math.floor((now - since) / 1000));
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`;
}

// L’orthographe seule ne distingue pas le h muet du h aspiré. Couvrir les noms courants de personnages.
const aspirated = /^(?:hache|hamster|haricot|harpe|hérisson|héros|hibou|homard|honte|houx|huit)(?:$|[ -])/iu;
export function deNom(name: string) {
  const initial = name.trim().normalize('NFC');
  const elide = /^[aeiouyhæœ]/iu.test(initial.normalize('NFD')) && !aspirated.test(initial);
  return elide ? `d’${initial}` : `de ${initial}`;
}

export function sentenceStart(summary: string) {
  return summary.replace(/[\p{L}\p{N}]/u, (letter) => letter.toLocaleUpperCase('fr'));
}

const seconds = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });
export const durationLabel = (duration: number) => `${seconds.format(duration)} s`;
/** `received` : durée des vidéos entières. `current` : durée du film, plus courte quand il coupe les blancs. */
export function filmDuration(planned: number, received: number, measured: number, count: number, current = received) {
  const plan = `Durée prévue : ${durationLabel(planned)}`;
  if (!measured) return plan;
  const total = `${plan} · ${measured === count ? 'Reçue' : 'Estimée'} : ${durationLabel(received)}`;
  return durationLabel(current) === durationLabel(received) ? total : `${total} · Dans le film : ${durationLabel(current)}`;
}
const precise = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** Repère de calage : toujours deux décimales, pour que le nombre ne saute pas quand on déplace le curseur. */
export const timeLabel = (time: number) => precise.format(time);
/** « 26 décembre 2026 à 14:05 » : le créateur doit savoir ce qu'il perd avant de restaurer. */
export const dateCopie = (date: number | null) =>
  date === null ? '' : new Date(date).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' });
export const sceneCount = (count: number) => `${count} scène${count > 1 ? 's' : ''}`;

/* Texte affiché à partir de contenus extérieurs (description TikTok, réponses de l’IA). */

/** Titre lisible tiré d'une description TikTok : sans hashtags, mentions ni emoji, coupé au mot. */
export function cleanTitle(desc: string, url = '', author = '', max = 60): string {
  const t = String(desc || '')
    .replace(/[#@][\p{L}\p{N}_.]+/gu, ' ')
    .replace(/\p{Extended_Pictographic}|\u{FE0F}|\u{200D}/gu, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s\p{P}]+|[\s,;:|–—-]+$/gu, '')
    .trim();
  if (t) {
    if (t.length <= max) return t;
    const cut = t.slice(0, max + 1);
    const sp = cut.lastIndexOf(' ');
    return `${(sp > max / 2 ? cut.slice(0, sp) : t.slice(0, max)).replace(/[\s,;:|]+$/, '')}…`;
  }
  if (author) return `Vidéo de @${author}`;
  if (url) return 'Vidéo TikTok';
  return '';
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const inline = (s: string) =>
  esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[\s(])[*_]([^*_\s][^*_]*?)[*_](?=[\s).,;:!?]|$)/g, '$1<em>$2</em>')
    .replace(/`([^`]+)`/g, '<code>$1</code>');

/** Markdown des propositions (titres, listes, gras) en HTML sûr : tout le texte est échappé
    avant mise en forme, aucune balise venue du texte ne passe. */
export function renderMd(md: string): string {
  const out: string[] = [];
  let list: 'ul' | 'ol' | null = null;
  let para: string[] = [];
  const flushPara = () => {
    if (para.length) out.push(`<p>${para.map(inline).join('<br>')}</p>`);
    para = [];
  };
  const closeList = () => {
    if (list) out.push(`</${list}>`);
    list = null;
  };
  const lines = String(md || '').split(/\r?\n/);
  const cells = (row: string) =>
    row
      .trim()
      .slice(1, -1)
      .split('|')
      .map((cell) => inline(cell.trim()));
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    if (/^\s*\|.+\|\s*$/.test(raw) && /^\s*\|(?:\s*:?-{2,}:?\s*\|)+\s*$/.test(lines[i + 1] || '')) {
      flushPara();
      closeList();
      out.push('<table><thead><tr>', ...cells(raw).map((c) => '<th scope="col">' + c + '</th>'), '</tr></thead><tbody>');
      i++;
      while (/^\s*\|.+\|\s*$/.test(lines[i + 1] || '')) {
        out.push('<tr>', ...cells(lines[++i]).map((c) => '<td>' + c + '</td>'), '</tr>');
      }
      out.push('</tbody></table>');
      continue;
    }
    const line = raw
      .trimEnd()
      .replace(/^\s*>\s+/, '')
      .replace(/^\s*-{3,}$/, '');
    const h =
      line.match(/^#{1,6}\s+(.*)$/) ?? line.match(/^((?:🎬\s*)?Résumé de la vidéo source.*|(?:🍐\s*)?Proposition d['’]adaptation.*)$/i);
    const meta = line.match(/^\s*(?:[-*•]\s+)?(?:\*\*)?(Hook|Fin|Ton)(?:\*\*)?\s*:(?:\*\*)?\s*(.*)$/i);
    const ul = line.match(/^\s*[-*•]\s+(.*)$/);
    const ol = line.match(/^\s*\d+[.)]\s+(.*)$/);
    if (!line.trim()) {
      flushPara();
      closeList();
    } else if (h) {
      flushPara();
      closeList();
      out.push(`<h3>${inline(h[1])}</h3>`);
    } else if (meta) {
      flushPara();
      closeList();
      out.push(`<p class="metadata"><strong>${inline(meta[1])}</strong> <span>${inline(meta[2])}</span></p>`);
    } else if (ul || ol) {
      flushPara();
      const kind = ul ? 'ul' : 'ol';
      if (list !== kind) {
        closeList();
        out.push(`<${kind}>`);
        list = kind;
      }
      out.push(`<li>${inline((ul || ol)?.[1] || '')}</li>`);
    } else {
      closeList();
      para.push(line);
    }
  }
  flushPara();
  closeList();
  return out.join('');
}
