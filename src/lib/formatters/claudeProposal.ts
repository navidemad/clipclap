/** Nettoyage d’affichage uniquement. Le texte et le HTML du brouillon servent encore à l’import. */
export function sanitizeClaudeProposal(raw?: string | null): string {
  if (!raw) return '';
  const lines: string[] = [];
  let previous = '';
  for (const source of raw.replace(/\r\n?/g, '\n').split('\n')) {
    let line = source.replace(/[\p{Co}\p{Cc}]/gu, (c) => (c === '\t' ? c : '')).trimEnd();
    if (!line && source.trim()) continue;
    if (!previous) line = line.replace(/^\s*Claude\s+responded\s*:\s*/i, '');
    const text = line.trim();
    if (
      /^(?:>\s*)?[*_]*En attente de ta validation de l['’]adaptation avant la génération du package de production complet\.?[*_]*$/iu.test(
        text,
      )
    )
      continue;
    if (text && (/^[\s≡≣☰─-▟|_=•·]+$/u.test(text) || text === previous)) continue;
    if (text) previous = text;
    if (text || (lines.length && lines.at(-1))) lines.push(line);
  }

  // La capture peut contenir le titre, le résumé de réflexion et à nouveau le titre.
  // Limiter la coupe à cette introduction pour ne pas effacer de réplique ou de scène.
  const title = lines[0]?.trim();
  if (title && /^(?:#{1,6}\s+|🎬|🍐|(?:\*\*)?(?:Résumé|Proposition d['’]adaptation)(?=\s|$))/iu.test(title)) {
    const repeat = lines.slice(0, 7).findIndex((line, i) => i > 0 && line.trim() === title);
    if (repeat > 0 && !lines.slice(1, repeat).some((line) => /(?:\d+\s*(?:à|-|s\b)|\b(?:Hook|Ton|Fin|Scène)\b)/u.test(line))) {
      return lines.slice(repeat).join('\n').trim();
    }
  }
  return lines.join('\n').trim();
}
