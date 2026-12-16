import { repliques, type Scene } from './parse';

/** Une seule prise parlée, la plus courte possible. Si le film a déjà avancé,
 * ne jamais proposer de relancer une prise existante pour le simple test. */
export function voiceSample(scenes: Pick<Scene, 'n' | 'dur' | 'vid'>[], ready: Record<string, boolean>) {
  if (scenes.length < 2) return;
  const clips = scenes.filter((s) => ready[`video:${s.n}`]);
  if (clips.length > 1) return;
  const candidate = (clips.length ? clips : scenes).filter((s) => repliques(s.vid).length).sort((a, b) => a.dur - b.dur)[0];
  return candidate?.n;
}
