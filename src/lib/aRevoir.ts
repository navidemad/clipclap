import { scenesARevoir } from './avantExport';
import { repliques } from './parse';
import { production } from './production.svelte';
import type { Reviewed } from './quality';
import type { Verification } from './verification.svelte';

/** Scènes du film ouvert que les contrôles signalent encore. L’export et la publication montrent la même liste. */
export const filmARevoir = (clips: Reviewed[], verification: Pick<Verification, 'propositions' | 'calages'>) =>
  scenesARevoir(clips, verification.propositions(false), {
    sansVoix: production.timeline.filter((s) => repliques(s.vid).length && production.calage(s) === 'estime').map((s) => s.n),
    decalees: verification.calages.map((c) => c.n),
  });
