import { mount, tick, unmount } from 'svelte';
import { expect, test } from 'vitest';
import FilmPlayer from '../src/components/FilmPlayer.svelte';
import { production } from '../src/lib/production.svelte';
import { fixture, parse } from './load';

test('l’aperçu garde les bandes du film pour une vidéo importée et remplit le cadre avec une prise Grok', async () => {
  // Rogner une vidéo 4:3 dans l’aperçu alors que le film la garde entière ferait juger un autre cadrage.
  const target = document.createElement('div');
  production.pkg = parse.parsePackage(parse.mdToHtml(fixture('conforme')));
  production.jobs = [{ id: 'vid:1', kind: 'video', out: 'video:1', n: 1 }];
  production.urls = { 'video:1': 'blob:video' };
  production.ready = { 'video:1': true };
  const app = mount(FilmPlayer, { target, props: { inline: true, selected: 1 } });
  try {
    const video = target.querySelector('video');
    const ajustement = async (videoWidth, videoHeight) => {
      Object.defineProperties(video, {
        videoWidth: { value: videoWidth, configurable: true },
        videoHeight: { value: videoHeight, configurable: true },
      });
      video.dispatchEvent(new Event('loadedmetadata'));
      await tick();
      return video.style.objectFit;
    };
    expect(await ajustement(640, 480)).toBe('contain');
    expect(await ajustement(720, 1264)).toBe('');
  } finally {
    await unmount(app);
  }
});
