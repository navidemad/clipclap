import { drawOverlay, validOverlay } from './overlay';
import { badgeText, type Cover } from './thumbnail';

const width = 1080;
const height = 1920;
const font = '900 100px "Onest Variable", sans-serif';
const outline = 16;

// Répartir les mots selon leur largeur imprimée. Ne jamais isoler le ? final.
function wrap(ctx: OffscreenCanvasRenderingContext2D, title: string, count: number) {
  const words = title.split(/ (?=[^?!:;»])/u);
  const widths = words.map((word) => ctx.measureText(word).width);
  const lines: string[] = [];
  let remaining = widths.reduce((a, b) => a + b, 0);
  let start = 0;
  for (let n = Math.min(words.length, count); n > 1; n--) {
    const target = remaining / n;
    let end = start + 1;
    let used = widths[start];
    while (end <= words.length - n && used + widths[end] / 2 < target) used += widths[end++];
    lines.push(words.slice(start, end).join(' '));
    start = end;
    remaining -= used;
  }
  lines.push(words.slice(start).join(' '));
  return lines;
}

function layout(ctx: OffscreenCanvasRenderingContext2D, title: string, count: number) {
  const lines = wrap(ctx, title, count).map((text) => {
    const m = ctx.measureText(text);
    return {
      text,
      x: (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2,
      ascent: m.actualBoundingBoxAscent,
      width: m.actualBoundingBoxLeft + m.actualBoundingBoxRight + outline,
      height: m.actualBoundingBoxAscent + m.actualBoundingBoxDescent + outline,
    };
  });
  const total = lines.reduce((h, line) => h + line.height, 0);
  const widest = Math.max(...lines.map((l) => l.width));
  // Garder le contour dans les 48–64 % et hors des boutons à droite, avec 3 px de sécurité en haut et en bas.
  const scale = Math.min((height * 0.16 - 6) / total, (width * 0.69) / widest);
  return { lines, total, scale };
}

/** Calque transparent du titre et du badge, sans illustration ni écriture dans le projet.
    `echelle` : une petite vignette se dessine en petit, sinon six rendus à la fois figent la frappe. */
export function previewTitle(options: Cover, echelle = 1) {
  return compose(options, undefined, echelle);
}

// Une photo choisie pour l’export local remplit le cadre.
export function localCover(options: Cover, image?: Blob) {
  return compose(options, image);
}

async function compose(options: Cover, image?: Blob, echelle = 1) {
  const canvas = new OffscreenCanvas(width * echelle, height * echelle);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Dessin du titre indisponible. Redémarre ClipClap puis récupère le résultat.');
  ctx.scale(echelle, echelle);
  if (image) {
    const bitmap = await createImageBitmap(image);
    try {
      const zoom = Math.max(width / bitmap.width, height / bitmap.height);
      const w = bitmap.width * zoom;
      const h = bitmap.height * zoom;
      ctx.drawImage(bitmap, (width - w) / 2, (height - h) / 2, w, h);
    } finally {
      bitmap.close();
    }
  }
  const { title, style = 'classic' } = options;
  if (options.overlay && validOverlay(options.overlay, title)) {
    await drawOverlay(ctx, options.overlay, title, badgeText(options));
    return canvas.convertToBlob({ type: 'image/png' });
  }
  const ice = style === 'ice';
  const styled = style !== 'classic';
  const text = title.trim().replace(/\s+/gu, ' ').toUpperCase();
  await document.fonts.load(font, text);
  ctx.font = font;
  ctx.letterSpacing = '3px';
  ctx.lineJoin = 'round';
  ctx.lineWidth = outline;
  ctx.strokeStyle = '#000';
  ctx.fillStyle = '#fff';
  const two = layout(ctx, text, 2);
  const three = layout(ctx, text, 3);
  const { lines, total, scale } = three.scale > two.scale ? three : two;
  ctx.save();
  ctx.translate(width / 2, height * (styled ? 0.64 : 0.56) - (total * scale) / 2);
  ctx.scale(scale, scale);
  if (styled) {
    ctx.shadowColor = '#080819';
    // Le canevas ne met pas l’ombre à l’échelle.
    ctx.shadowBlur = 18 * echelle;
    ctx.shadowOffsetY = 10 * echelle;
  }
  for (const line of lines) {
    const y = line.ascent + outline / 2;
    ctx.save();
    if (styled) {
      const paint = ctx.createLinearGradient(0, 0, 0, line.height);
      const accent = ice ? '#06dfff' : '#ff623d';
      paint.addColorStop(0, '#ffffff');
      paint.addColorStop(0.46, ice && line === lines[0] && lines.length > 1 ? '#ffffff' : accent);
      paint.addColorStop(1, ice ? '#1665ed' : '#ab0719');
      ctx.fillStyle = paint;
      ctx.strokeStyle = ice ? '#041844' : '#300712';
      if (ice && line === lines.at(-1)) ctx.transform(1, 0, -0.22, 1, line.height * 0.11, 0);
      ctx.strokeText(line.text, line.x, y + 5);
    }
    ctx.strokeText(line.text, line.x, y);
    ctx.shadowColor = 'transparent';
    ctx.fillText(line.text, line.x, y);
    ctx.restore();
    ctx.translate(0, line.height);
  }
  ctx.restore();
  const label = badgeText(options);
  if (label) {
    const w = ctx.measureText(label).width + 86;
    ctx.translate(width / 2, height * (styled ? 0.7675 : 0.6875));
    ctx.scale(Math.min(0.85, (width * 0.66) / w), 0.85);
    ctx.fillStyle = styled ? (ice ? '#064acc' : '#af101d') : '#ffcb40';
    if (styled) {
      ctx.strokeStyle = ice ? '#4ef0ff' : '#ffac72';
      ctx.lineWidth = 6;
      ctx.rotate(-0.035);
    }
    ctx.beginPath();
    ctx.roundRect(-w / 2, -64, w, 128, styled ? 9 : 32);
    ctx.stroke();
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = styled ? '#ffffff' : '#101010';
    ctx.fillText(label, 0, 35);
  }
  return canvas.convertToBlob({ type: 'image/png' });
}

// Les frappes rapprochées ne doivent pas lancer plusieurs encodages PNG ni laisser
// une ancienne composition remplacer celle de la dernière frappe.
export function watchOverlay(options: Cover, show: (url: string, failure: string) => void, echelle = 1) {
  let active = true;
  let url = '';
  const timer = setTimeout(async () => {
    try {
      const blob = await previewTitle(options, echelle);
      if (active) {
        url = URL.createObjectURL(blob);
        show(url, '');
      }
    } catch {
      if (active) show('', 'Titre indisponible. Quitte cette page puis reviens.');
    }
  }, 120);
  return () => {
    active = false;
    clearTimeout(timer);
    // L’ancien titre reste affiché pendant le dessin du suivant : l’effacer ferait clignoter l’affiche à chaque lettre.
    if (url) setTimeout(() => URL.revokeObjectURL(url), 3000);
  };
}

/** Copie 9:16 réduite de l’image, jointe aux demandes de calque pour dégager les visages. */
export async function reduire(blob: Blob) {
  const bitmap = await createImageBitmap(blob);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 432;
    canvas.height = 768;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image illisible. Choisis une autre image.');
    const zoom = Math.max(canvas.width / bitmap.width, canvas.height / bitmap.height);
    const w = bitmap.width * zoom;
    const h = bitmap.height * zoom;
    ctx.drawImage(bitmap, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
    return canvas.toDataURL('image/jpeg', 0.82);
  } finally {
    bitmap.close();
  }
}
