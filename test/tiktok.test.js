// @vitest-environment node
import { expect, test, vi } from 'vitest';
import { acp } from '../src/lib/acp';
import { pickCaptions, readTikTok } from '../src/lib/tiktok';

vi.mock('../src/lib/acp', () => ({ acp: vi.fn() }));

test('une piste française vide ne masque pas une piste exploitable dans une autre langue', () => {
  const subs = [
    { lang: 'fr', text: 'WEBVTT\n\nNOTE vide' },
    { lang: 'en', text: 'WEBVTT\n\n00:00.200 --> 00:01.800\n<i>Hi!</i>' },
  ];
  expect(pickCaptions(subs)).toMatchObject({ lang: 'en', text: 'Hi!', cues: [{ start: 0.2, end: 1.8, text: 'Hi!' }] });
  // Une page d’erreur n’est pas un dialogue.
  expect(pickCaptions([{ lang: 'fr', text: '<html>Erreur</html>' }])).toBeUndefined();
});

test('le français passe avant les autres langues, même si TikTok le liste après', () => {
  const vtt = (t) => `WEBVTT\n\n00:00.500 --> 00:01.500\n${t}`;
  expect(
    pickCaptions([
      { lang: 'en', text: vtt('Who?') },
      { lang: 'fr-FR', text: vtt('Qui est là ?') },
    ])?.text,
  ).toBe('Qui est là ?');
});

test('la liaison locale lit TikTok : aucun onglet, et la vidéo reçue garde son rang pour demander la suivante', async () => {
  acp.mockImplementationOnce(async (_agent, _action, opts) => {
    opts.info({ info: { desc: 'Film', author: 'a', duration: 3 }, subs: [], video: { index: 1, total: 4 } });
    return { data: btoa('clip'), cut: false };
  });
  const r = await readTikTok('https://www.tiktok.com/@a/video/1', 1);
  expect(acp).toHaveBeenCalledWith('tiktok', { url: 'https://www.tiktok.com/@a/video/1', essai: 1 }, expect.any(Object));
  expect(r.video).toMatchObject({ index: 1, total: 4 });
  expect(await r.video.blob.text()).toBe('clip');
  expect(r.video.blob.type).toBe('video/mp4');
});
