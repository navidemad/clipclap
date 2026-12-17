import { direction, type Scene } from './parse';

export const ambiances = [
  {
    nom: 'Suspense',
    bpm: 96,
    accords: [
      [45, 48, 52],
      [41, 45, 48],
      [38, 41, 45],
      [40, 44, 47],
    ],
    motif: [0, 1, 2, 1, 0, 1, 2, 3],
  },
  {
    nom: 'Émotion',
    bpm: 72,
    accords: [
      [50, 54, 57],
      [45, 49, 52],
      [47, 50, 54],
      [43, 47, 50],
    ],
    motif: [2, 1, 0, 1, 3, 2, 1, 2],
  },
  {
    nom: 'Énergie',
    bpm: 128,
    accords: [
      [43, 47, 50],
      [50, 54, 57],
      [52, 55, 59],
      [48, 52, 55],
    ],
    motif: [0, 2, 3, 1, 2, 0, 1, 2],
  },
];
type Ambiance = (typeof ambiances)[number];
type Plan = Pick<Scene, 'n' | 'vid' | 'dur'>;
const hz = 22050;

export function partition(scenes: Plan[], scene?: number) {
  const cible = scenes.find((s) => s.n === scene) ?? scenes.findLast((s) => direction(s.vid).mode === 'action') ?? scenes.at(-1);
  if (!cible || scenes.some((s) => !Number.isFinite(s.dur) || s.dur <= 0)) return;
  const duree = scenes.reduce((t, s) => t + s.dur, 0);
  // Limite la mémoire du rendu local, y compris sur les scénarios importés.
  if (duree > 300) return;
  const sommet = scenes.slice(0, scenes.indexOf(cible)).reduce((t, s) => t + s.dur, 0);
  return { duree, sommet, cible: cible.n };
}

function entete(taille: number) {
  const buffer = new ArrayBuffer(44 + taille * 2);
  const vue = new DataView(buffer);
  const tag = (offset: number, texte: string) => new Uint8Array(buffer, offset, 4).set(new TextEncoder().encode(texte));
  tag(0, 'RIFF');
  vue.setUint32(4, 36 + taille * 2, true);
  tag(8, 'WAVE');
  tag(12, 'fmt ');
  vue.setUint32(16, 16, true);
  vue.setUint16(20, 1, true); // PCM mono, 16 bits
  vue.setUint16(22, 1, true);
  vue.setUint32(24, hz, true);
  vue.setUint32(28, hz * 2, true);
  vue.setUint16(32, 2, true);
  vue.setUint16(34, 16, true);
  tag(36, 'data');
  vue.setUint32(40, taille * 2, true);
  return vue;
}

// Une seule grille rythmique par partie. La reprise tombe exactement sur le premier
// échantillon de la scène choisie, même après un clip de durée fractionnaire.
export function composer(plan: NonNullable<ReturnType<typeof partition>>, style: Ambiance) {
  const { duree, sommet } = plan;
  const piste = new Float32Array(Math.round(hz * duree));
  const temps = 60 / style.bpm;
  function note(debut: number, longueur: number, midi: number, gain: number, decay: number) {
    const pas = (2 * Math.PI * 440 * 2 ** ((midi - 69) / 12)) / hz;
    const start = Math.round(debut * hz);
    const count = Math.min(Math.round(longueur * hz), piste.length - start);
    for (let i = 0; i < count; i++) {
      const enveloppe = Math.min(1, i / (hz * 0.012), (count - i - 1) / (hz * 0.08)) * Math.exp((-decay * i) / hz);
      piste[start + i] += gain * enveloppe * (Math.sin(pas * i) + 0.2 * Math.sin(2 * pas * i));
    }
  }
  function jouer(debut: number, fin: number, reprise: boolean) {
    for (let k = 0; debut + (k * temps) / 2 < fin; k++) {
      const t = debut + (k * temps) / 2;
      const accord = style.accords[Math.floor(k / 8) % style.accords.length];
      const force = reprise ? 1 - (0.45 * (t - debut)) / (fin - debut) : 0.42 + (0.48 * t) / fin;
      const jouerNote = (beats: number, midi: number, gain: number, decay: number) =>
        note(t, Math.min(fin - t, beats * temps), midi, force * gain, decay);
      if (k % 8 === 0) for (const n of accord) jouerNote(4, n + 12, 0.085, 0.5);
      if (k % 2 === 0) jouerNote(1, accord[0] - 12, 0.29, 2.4);
      const degre = style.motif[k % 8];
      if (k % 2 === 0 || force > 0.72) jouerNote(1, degre === 3 ? accord[0] + 24 : accord[degre] + 12, 0.22, 4);
      if (reprise && k === 0) jouerNote(3, accord[0] + 24, 0.17, 1.6);
    }
  }
  jouer(0, Math.max(0, sommet - temps / 2), false);
  jouer(sommet, duree, true);
  const wav = entete(piste.length);
  for (let i = 0; i < piste.length; i++) wav.setInt16(44 + i * 2, Math.round(32767 * Math.tanh(piste[i])), true);
  return new File([wav.buffer], `${style.nom} - scène ${plan.cible}.wav`, { type: 'audio/wav' });
}
