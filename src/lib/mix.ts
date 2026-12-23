export interface Mix {
  font: number;
  marginV: number;
  outline: number;
  yellow: boolean;
  /** Mot par mot, avec la couleur du personnage ; sinon la phrase entière */
  mots: boolean;
  /** Couleurs choisies à la main, par nom de personnage normalisé. Les autres viennent des planches. */
  couleurs?: Record<string, string>;
  music?: 'mp3' | 'wav';
  volume: number;
  duck: boolean;
  fade: boolean;
}
export const defaultMix: Mix = { font: 10, marginV: 70, outline: 2, yellow: false, mots: true, volume: 15, duck: true, fade: true };
/** Les films réglés avant les sous-titres mot par mot n'ont pas `mots` : ils prennent la nouvelle présentation. */
export function checkedMix(value: Omit<Mix, 'mots'> & { mots?: boolean }): Mix {
  const { font, marginV, outline, yellow, mots = true, couleurs, music, volume, duck, fade } = value;
  if (
    ![9, 10, 11, 12, 13, 14].includes(font) ||
    ![60, 70, 85, 100, 120].includes(marginV) ||
    ![0.5, 1, 1.5, 2].includes(outline) ||
    (music !== undefined && music !== 'wav' && music !== 'mp3') ||
    (couleurs !== undefined &&
      (Object.prototype.toString.call(couleurs) !== '[object Object]' ||
        Object.keys(couleurs).length > 100 ||
        !Object.values(couleurs).every((c) => /^#[0-9a-f]{6}$/i.test(c)))) ||
    ![yellow, mots, duck, fade].every((v) => typeof v === 'boolean') ||
    !Number.isInteger(volume) ||
    volume < 0 ||
    volume > 100
  )
    throw new Error('Réglages de montage invalides. Vérifie le son et les sous-titres.');
  return { font, marginV, outline, yellow, mots, ...(couleurs && { couleurs: { ...couleurs } }), music, volume, duck, fade };
}
/** Présentation des sous-titres à reprendre dans un nouveau film. Les couleurs et le son restent propres à chaque film. */
export function styleRepris({ font, marginV, outline, yellow, mots }: Mix) {
  return checkedMix({ ...defaultMix, font, marginV, outline, yellow, mots });
}
export function audioFormat(bytes: Uint8Array) {
  const tag = new TextDecoder().decode(bytes);
  if (tag.startsWith('RIFF') && tag.slice(8, 12) === 'WAVE') return 'wav';
  if (tag.startsWith('ID3') || (bytes[0] === 255 && (bytes[1] & 230) === 226)) return 'mp3';
  throw new Error('Format inconnu. Choisis une musique MP3 ou WAV.');
}
export async function checkTrack(blob: Blob) {
  const format = audioFormat(new Uint8Array(await blob.slice(0, 12).arrayBuffer()));
  const player = new Audio();
  const url = URL.createObjectURL(blob);
  try {
    await new Promise<void>((resolve, reject) => {
      const fail = () => reject(new Error('Musique illisible. Choisis un autre MP3 ou WAV.'));
      const timer = setTimeout(fail, 15000);
      player.onloadeddata = () => {
        clearTimeout(timer);
        if (player.duration > 0 && Number.isFinite(player.duration)) resolve();
        else fail();
      };
      player.onerror = () => {
        clearTimeout(timer);
        fail();
      };
      player.preload = 'auto';
      player.src = url;
    });
  } finally {
    player.removeAttribute('src');
    player.load();
    URL.revokeObjectURL(url);
  }
  return format;
}
export function audioMap(mix: Mix, seconds: number) {
  if (!mix.music || !mix.volume) return ['-map', '0:v:0', '-map', '1:a:0'];
  if (!Number.isFinite(seconds) || seconds <= 0) throw new Error('Durée du film inconnue. Vérifie tes vidéos.');
  const fade = Math.min(1, seconds / 2);
  const fades = mix.fade ? `,afade=t=in:d=${fade},afade=t=out:st=${(seconds - fade).toFixed(3)}:d=${fade}` : '';
  const music = `[2:a]aresample=48000,asetpts=N/SR/TB,volume=${mix.volume / 100}${fades}[bg]`;
  const duck = mix.duck
    ? ';[1:a]asplit[voice][key];[bg][key]sidechaincompress=threshold=0.025:ratio=8:attack=15:release=450[quiet];[voice][quiet]'
    : ';[1:a][bg]';
  return [
    '-stream_loop',
    '-1',
    '-f',
    mix.music,
    '-i',
    `musique.${mix.music}`,
    '-filter_complex',
    `${music}${duck}amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95:level=0:latency=1[mix]`,
    '-map',
    '0:v:0',
    '-map',
    '[mix]',
  ];
}

export const fontChoices = [
  [9, 'Petit'],
  [10, 'Standard'],
  [11, 'Moyen'],
  [12, 'Grand'],
  [13, 'Très grand'],
  [14, 'Maximum'],
] as const;

export const marginVChoices = [
  [60, 'Bas'],
  [70, 'Standard'],
  [85, 'Relevés'],
  [100, 'Plus haut'],
  [120, 'Centre'],
] as const;

export const outlineChoices = [
  [0.5, 'Très fin'],
  [1, 'Fin'],
  [1.5, 'Normal'],
  [2, 'Épais'],
] as const;
