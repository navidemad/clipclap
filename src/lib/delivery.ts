export const downloadMediaLabel = 'Copier les images et vidéos';
export const backupLabel = 'Sauvegarder le projet (.studio)';

export function copyFailure(reason: string) {
  const detail = reason.trim().replace(/\.+$/, '');
  const cause =
    detail && !/^Ouvre (?:ClipClap|le Studio) pour enregistrer ce fichier$/.test(detail)
      ? detail + (/[!?…]$/.test(detail) ? ' ' : '. ')
      : '';
  return `Fichier gardé dans ClipClap. ${cause}Vérifie le dossier, puis clique sur « ${downloadMediaLabel} » dans « Fichiers du film ».`;
}

export function restoreCopyMessage(text: string) {
  const legacy =
    /^Fichier gardé dans le Studio\. Vérifie le dossier puis clique sur « Enregistrer les médias dans le dossier » dans « Fichiers du film » \((.*)\)\.$/s.exec(
      text,
    );
  return legacy ? copyFailure(legacy[1]) : text;
}
