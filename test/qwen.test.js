// @vitest-environment node
import { expect, test } from 'vitest';
import { archiveQwen } from '../desktop/src/moteur/poids';
import { wav } from '../desktop/src/moteur/qwen';
import { HZ, MAX_SAMPLES, passages } from '../src/lib/passages';

test('le repère de reprise tombe dans une pause sans perdre ni répéter un échantillon de voix', () => {
  const pcm = new Float32Array(43 * HZ).fill(0.5);
  pcm.fill(0, 14.9 * HZ, 15.1 * HZ);
  const parts = passages(pcm);
  expect(parts[0]).toEqual({ start: 0, end: 15 * HZ });
  let previous = 0;
  for (const { start, end } of parts) {
    expect(start).toBe(previous);
    expect(end - start).toBeGreaterThanOrEqual(2 * HZ);
    expect(end - start).toBeLessThanOrEqual(MAX_SAMPLES);
    previous = end;
  }
  expect(previous).toBe(pcm.length);
  expect(passages(new Float32Array(MAX_SAMPLES + 1)).at(-1).start).toBe(18 * HZ + 1);
});

test('la coquille refuse les chemins et les passages démesurés, et borne le niveau sans inverser le signe', () => {
  for (const value of ['C:/audio.wav', new Float32Array(), new Float32Array(MAX_SAMPLES + 1)]) expect(() => wav(value)).toThrow(/invalide/);
  const data = wav(new Float32Array([-1.2, 0, 1.2]));
  expect(data.readUInt32LE(24)).toBe(16000);
  expect(data.readUInt32LE(40)).toBe(6);
  expect([44, 46, 48].map((i) => data.readInt16LE(i))).toEqual([-32767, 0, 32767]);
});

test('les postes Windows utilisent Vulkan sans imposer CUDA, le Mac utilise le paquet Apple Silicon', () => {
  expect(archiveQwen('win32-x64').nom).toMatch(/win-vulkan-x64.zip$/);
  expect(archiveQwen('darwin-arm64').nom).toMatch(/macos-arm64.tar.gz$/);
  expect(() => archiveQwen('darwin-x64')).toThrow(/indisponible/);
});
