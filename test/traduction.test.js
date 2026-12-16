import { expect, test, vi } from 'vitest';
import { acp } from '../src/lib/acp';
import { draft } from '../src/lib/draft.svelte';
import { captionsFile, sourceLines, translatedLines } from '../src/lib/traduction';

vi.mock('../src/lib/acp', () => ({ acp: vi.fn() }));
const cues = [
  { start: 1.25, end: 3, text: 'Hi!' },
  { start: 6, end: 8, text: 'Bye!' },
];

test('les silences de la source restent aux mêmes endroits dans les deux formats', () => {
  const lines = ['Salut !', 'Au revoir !'];
  expect(captionsFile(cues, lines, 'srt')).toBe(
    '1\n00:00:01,250 --> 00:00:03,000\nSalut !\n\n2\n00:00:06,000 --> 00:00:08,000\nAu revoir !\n',
  );
  expect(captionsFile(cues, lines, 'vtt')).toContain('WEBVTT\n\n00:00:01.250 --> 00:00:03.000\nSalut !');
  // Whisper peut omettre le dernier repère. Ne pas perdre la fin de la transcription.
  expect(sourceLines('Hi! Bye! Wait!', cues)).toEqual(['Hi! Bye! Wait!']);
});

test('une traduction incomplète ou décalée ne doit jamais être calée sur les répliques', () => {
  for (const data of ['["Salut !"]', '["Salut !"," "]', '["Salut !",2]', 'pas de JSON']) {
    expect(() => translatedLines(data, 2)).toThrow(/incomplète/);
  }
});

test('arrêter puis reprendre traduit uniquement les dialogues et préserve le choix du texte à adapter', async () => {
  draft.reset();
  vi.stubGlobal('fetch', async () => new Response('Traduis'));
  const save = vi.spyOn(draft, 'save').mockResolvedValue();
  Object.assign(draft.d, { transcript: 'Hi! Bye!', sourceCues: cues, frames: [{ data: 'photo privée' }] });
  try {
    acp.mockImplementationOnce(async () => {
      draft.abort();
      return { data: '["A","B"]' };
    });
    await draft.translate();
    expect(draft.translation).toBeUndefined();
    expect(draft.d.transcript).toBe('Hi! Bye!');
    acp.mockResolvedValueOnce({ data: '["Salut !","Au revoir !"]' });
    await draft.translate();
    expect(acp.mock.calls[1][1].images).toEqual([]);
    expect(draft.translation.lines).toEqual(['Salut !', 'Au revoir !']);
    expect(draft.firstMessage()).toContain('Hi! Bye!');
    draft.translation.use = true;
    expect(draft.firstMessage()).toContain('Salut !\nAu revoir !');
    expect(draft.d.turns).toEqual([]);
    draft.d.transcript = 'Another story';
    expect(draft.translation).toBeUndefined();
    expect(draft.firstMessage()).toContain('Another story');
  } finally {
    vi.unstubAllGlobals();
    save.mockRestore();
    draft.reset();
  }
});
