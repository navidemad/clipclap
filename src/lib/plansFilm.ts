import { repliques, type Scene } from './parse';
import type { production } from './production.svelte';
import type { Reviewed } from './quality';
import { stateOf } from './states';

type Suivi = Pick<typeof production, 'jobs' | 'st' | 'suivi' | 'ready' | 'urls'>;

/** Les frises des visuels, de l’animation et du montage partagent les mêmes durées et états. */
export function plansFilm(timeline: Scene[], reviewed: Reviewed[], film: Suivi) {
  function pill(id: string) {
    const j = film.jobs.find((job) => job.id === id);
    const s = j ? film.st(j) : undefined;
    const status = j && film.suivi(j) ? 'run' : s?.st;
    return stateOf(!!j, !!j && !!film.ready[j.out], status, s?.pendingResult, s?.collectionFailed);
  }

  return timeline.map((sc, i) => ({
    warning: !!reviewed[i]?.report?.warnings.length,
    n: sc.n,
    title: sc.title,
    dur: sc.dur,
    img: pill(`img:${sc.n}`),
    vid: pill(`vid:${sc.n}`),
    image: film.ready[`scene:${sc.n}`] ? film.urls[`scene:${sc.n}`] : undefined,
    clip: film.ready[`video:${sc.n}`] ? film.urls[`video:${sc.n}`] : undefined,
    line: repliques(sc.vid).join(' '),
  }));
}
