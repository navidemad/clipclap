export async function mediaResponse(url: string) {
  const response = await fetch(url, { credentials: 'include', signal: AbortSignal.timeout(90000) });
  if (!response.ok) throw new Error(`Téléchargement impossible (HTTP ${response.status}).`);
  return response.blob();
}

export async function validateMedia(blob: Blob, kind: 'image' | 'video') {
  const error = new Error(kind === 'image' ? 'Image illisible. Choisis une image valide.' : 'Vidéo illisible. Choisis une vidéo valide.');
  if (!blob.size || (blob.type && blob.type !== 'application/octet-stream' && !blob.type.startsWith(`${kind}/`))) throw error;
  if (kind === 'image') {
    try {
      (await createImageBitmap(blob)).close();
    } catch {
      throw error;
    }
    return;
  }
  const video = document.createElement('video');
  const url = URL.createObjectURL(blob);
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(error), 20000);
      video.onloadeddata = () => {
        clearTimeout(timer);
        if (video.videoWidth && video.videoHeight) resolve();
        else reject(error);
      };
      video.onerror = () => {
        clearTimeout(timer);
        reject(error);
      };
      video.muted = true;
      video.preload = 'auto';
      video.src = url;
    });
    if (Number.isFinite(video.duration) && video.duration > 0) return video.duration;
  } finally {
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
  }
}
