export interface SourceCue {
  start: number;
  end: number;
  text: string;
}
function seconds(value: string) {
  return value
    .replace(',', '.')
    .split(':')
    .reduce((total, part) => total * 60 + Number(part), 0);
}
export function readCaptions(text: string): SourceCue[] {
  const cues: SourceCue[] = [];
  for (const block of text
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .split(/\n[ \t]*\n/)) {
    const lines = block.trim().split('\n');
    if (/^(WEBVTT|NOTE|STYLE|REGION)\b/.test(lines[0])) continue;
    const i = lines.findIndex((l) => l.includes('-->'));
    if (i < 0 || i > 1) continue;
    const times = lines[i].match(/^((?:\d+:)?[0-5]\d:[0-5]\d[.,]\d{3})\s+-->\s+((?:\d+:)?[0-5]\d:[0-5]\d[.,]\d{3})(?:\s|$)/);
    if (!times) continue;
    const start = seconds(times[1]),
      end = seconds(times[2]);
    const line = lines
      .slice(i + 1)
      .join(' ')
      .replace(/<[^>]*>/g, '')
      .trim();
    if (line && end > start && Number.isFinite(end)) cues.push({ start, end, text: line });
  }
  return cues.sort((a, b) => a.start - b.start);
}
