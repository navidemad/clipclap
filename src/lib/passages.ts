// Qwen ne date pas les mots. Couper près d'une pause donne des repères de lecture
// sans extrapoler des horaires à partir du nombre de caractères.
export const HZ = 16000;
export const MAX_SAMPLES = 20 * HZ;
export function passages(pcm: Float32Array) {
  const ranges = [];
  let start = 0;
  while (start < pcm.length) {
    let end = pcm.length;
    if (end - start > MAX_SAMPLES) {
      // Énergie sur 200 ms. Garder au moins deux secondes dans le dernier passage.
      let min = Infinity;
      const half = HZ / 10;
      for (let i = Math.min(start + MAX_SAMPLES, pcm.length - 2 * HZ); i >= start + 10 * HZ; i -= half) {
        let energy = 0;
        for (let j = i - half; j < i + half; j++) energy += pcm[j] ** 2;
        if (energy < min) {
          min = energy;
          end = i;
        }
      }
    }
    ranges.push({ start, end });
    start = end;
  }
  return ranges;
}
