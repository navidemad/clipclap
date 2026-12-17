import type { SourceCue } from './captions';
import { srtTime } from './parse';

export type Translation = { source: string; lines: string[]; use: boolean };

export function sourceLines(text: string, cues?: SourceCue[]) {
  const clean = (s: string) => s.replace(/\s/g, '');
  const lines = cues?.map((c) => c.text);
  return lines?.length && clean(lines.join('')) === clean(text)
    ? lines
    : text
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);
}

export function translatedLines(data: string, count: number): string[] {
  const error = new Error('Traduction incomplète. Ton texte est intact. Relance la traduction.');
  let lines: unknown;
  try {
    lines = JSON.parse(data.trim().replace(/^```(?:json)?\s*|\s*```$/gi, ''));
  } catch {
    throw error;
  }
  if (!Array.isArray(lines) || lines.length !== count || lines.some((s) => typeof s !== 'string' || !s.trim())) throw error;
  return lines.map((s) => s.trim().replace(/\s+/g, ' '));
}

export function captionsFile(cues: SourceCue[], lines: string[], format: 'srt' | 'vtt') {
  const vtt = format === 'vtt';
  const time = (s: number) => (vtt ? srtTime(s).replace(',', '.') : srtTime(s));
  return (
    (vtt ? 'WEBVTT\n\n' : '') +
    cues
      .map(({ start, end }, i) => {
        const text = vtt ? lines[i].replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;') : lines[i];
        return (vtt ? '' : i + 1 + '\n') + time(start) + ' --> ' + time(end) + '\n' + text + '\n';
      })
      .join('\n')
  );
}
