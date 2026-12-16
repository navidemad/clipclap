// Géométrie du calque dans un repère de 1 000 × 400. Aucune instruction de dessin
// exécutable, URL, police distante ou chaîne de texte fournie par le modèle.
type Shape = { points: number[][]; fill: string };
export type Overlay = {
  top: number;
  angle: number;
  shapes: Shape[];
  lines: { words: number; font: 'Onest' | 'Unbounded'; from: string; to: string; stroke: string; tilt: number }[];
  badge: { fill: string; ink: string; angle: number };
};
const between = (v: number, min: number, max: number) => Number.isFinite(v) && v >= min && v <= max;
const color = (v: unknown) => typeof v === 'string' && /^#[a-f0-9]{6}$/i.test(v);
export function validOverlay(o: Overlay, title: string) {
  return (
    !!o &&
    between(o.top, 920, 1080) &&
    between(o.angle, -6, 6) &&
    Array.isArray(o.shapes) &&
    o.shapes.length >= 1 &&
    o.shapes.length <= 16 &&
    o.shapes.every(
      (s) =>
        s &&
        color(s.fill) &&
        Array.isArray(s.points) &&
        between(s.points.length, 3, 32) &&
        s.points.every((p) => Array.isArray(p) && p.length === 2 && between(p[0], 0, 1000) && between(p[1], 0, 400)),
    ) &&
    Array.isArray(o.lines) &&
    between(o.lines.length, 1, 3) &&
    o.lines.every(
      (l) =>
        l &&
        Number.isSafeInteger(l.words) &&
        l.words > 0 &&
        (l.font === 'Onest' || l.font === 'Unbounded') &&
        color(l.from) &&
        color(l.to) &&
        color(l.stroke) &&
        between(l.tilt, -20, 20),
    ) &&
    o.lines.reduce((n, l) => n + l.words, 0) === title.trim().split(/\s+/u).length &&
    !!o.badge &&
    color(o.badge.fill) &&
    color(o.badge.ink) &&
    o.badge.fill.toLowerCase() !== o.badge.ink.toLowerCase() &&
    between(o.badge.angle, -6, 6)
  );
}
export function parseOverlay(data: string, title: string): Overlay {
  try {
    if (data.length <= 24000) {
      const o = JSON.parse(data.trim().replace(/^```(?:json)?\s*|\s*```$/gi, ''));
      if (validOverlay(o, title)) return o;
    }
  } catch {}
  throw new Error('Calque incomplet ou illisible. Ton rendu est conservé. Réessaie avec une consigne plus simple.');
}

export async function drawOverlay(ctx: OffscreenCanvasRenderingContext2D, o: Overlay, title: string, badge: string) {
  const words = title.trim().toUpperCase().split(/\s+/u);
  ctx.save();
  ctx.translate(540, o.top + 160);
  ctx.rotate((o.angle * Math.PI) / 180);
  ctx.scale(0.8, 0.8);
  ctx.translate(-500, -200);
  for (const shape of o.shapes) {
    ctx.fillStyle = shape.fill;
    ctx.beginPath();
    for (const [x, y] of shape.points) ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  const h = 352 / o.lines.length;
  for (const [i, l] of o.lines.entries()) {
    const text = words.splice(0, l.words).join(' ');
    const font = `900 100px "${l.font} Variable", sans-serif`;
    await document.fonts.load(font, text);
    ctx.save();
    ctx.font = font;
    const m = ctx.measureText(text);
    const a = m.actualBoundingBoxAscent,
      d = m.actualBoundingBoxDescent;
    const scale = Math.min(835 / (m.width + 16), h / (a + d + 18));
    ctx.translate(500, 24 + (i + 0.5) * h);
    ctx.transform(scale, 0, Math.tan((l.tilt * Math.PI) / 180) * scale, scale, 0, 0);
    const paint = ctx.createLinearGradient(0, -(a + d) / 2, 0, (a + d) / 2);
    paint.addColorStop(0, l.from);
    paint.addColorStop(1, l.to);
    ctx.lineWidth = 14;
    ctx.strokeStyle = l.stroke;
    ctx.fillStyle = paint;
    ctx.strokeText(text, 0, (a - d) / 2);
    ctx.fillText(text, 0, (a - d) / 2);
    ctx.restore();
  }
  ctx.restore();
  if (!badge) return;
  ctx.save();
  ctx.translate(540, o.top + 400);
  ctx.rotate((o.badge.angle * Math.PI) / 180);
  ctx.font = '900 72px "Onest Variable", sans-serif';
  await document.fonts.load(ctx.font, badge);
  const w = ctx.measureText(badge).width + 86;
  ctx.scale(Math.min(1, 710 / w), 1);
  ctx.fillStyle = o.badge.fill;
  ctx.beginPath();
  ctx.roundRect(-w / 2, -52, w, 104, 16);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = o.badge.ink;
  ctx.fillText(badge, 0, 25);
  ctx.restore();
}
