import { expect, test } from 'vitest';
import { gainFixe, gainMesure } from '../src/lib/gainVoix';

test('le gain amène chaque prise au même niveau sans faire saturer son pic ni monter le bruit d’une prise presque muette', () => {
  expect(gainFixe(-26, -14)).toBe(10);
  // Prise trop forte : elle descend au niveau des autres.
  expect(gainFixe(-10, -0.2)).toBe(-6);
  // Vraie scène : le claquement de la plaque qui casse laissait la voix 8 dB sous les autres scènes. Le limiteur le retient.
  expect(gainFixe(-23.4, -5)).toBe(7.4);
  // Au-delà de 12 dB retenus, l’écrasement s’entendrait : la montée s’arrête.
  expect(gainFixe(-26, -1)).toBe(10);
  expect(gainFixe(-30, -1)).toBe(11.5);
  expect(gainFixe(-60, -40)).toBe(24);
});

test('un silence ou une mesure absente laisse le son tel quel au lieu d’interrompre le montage', () => {
  for (const [lufs, pic] of [
    [-70, -80],
    [-Infinity, -Infinity],
    [Number.NaN, -3],
    [-20, Number.NaN],
    [-20, -Infinity],
  ])
    expect(gainFixe(lufs, pic)).toBe(0);
  for (const rapport of ['', 'erreur', 'lavfi.r128.I=-20.000', 'lavfi.r128.I=nan\nlavfi.r128.true_peaks_ch0=0.5'])
    expect(gainMesure(rapport)).toBe(0);
});

test('seule la dernière mesure compte, sur la voie la plus forte', () => {
  // Au début du fichier la mesure ne connaît que le premier souffle : le prendre ferait saturer la suite.
  const image = (i, gauche, droite) =>
    `frame:1 pts:4800 pts_time:0.1\nlavfi.r128.M=-30.1\nlavfi.r128.I=${i}\nlavfi.r128.true_peaks_ch0=${gauche}\nlavfi.r128.true_peaks_ch1=${droite}\n`;
  expect(gainMesure(image('-50.000', '0.001', '0.001') + image('-22.000', '0.100', '0.200'))).toBe(6);
  expect(gainMesure('lavfi.r128.I=-22.000\r\nlavfi.r128.true_peaks_ch0=0.100\r\n')).toBe(6);
});
