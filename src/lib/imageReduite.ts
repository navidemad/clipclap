/** Image réduite pour une demande à l’IA. Les dimensions rendues sont celles du fichier d’origine. */
export async function imageReduite(blob: Blob, cote: number) {
  const bitmap = await createImageBitmap(blob);
  try {
    const { width: largeur, height: hauteur } = bitmap;
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, cote / Math.max(largeur, hauteur));
    canvas.width = largeur * scale;
    canvas.height = hauteur * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image illisible. Rouvre le film.');
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return { data: canvas.toDataURL('image/jpeg', 0.9), largeur, hauteur };
  } finally {
    bitmap.close();
  }
}
