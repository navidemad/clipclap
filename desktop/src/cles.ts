// Clés publiques ed25519 qui signent les index de mise à jour (format brut, 32 octets en base64).
// Les clés privées n’existent que dans les secrets de ce dépôt : STUDIO_UPDATE_KEY et STUDIO_UPDATE_KEY_SECOURS.
// Si la principale fuit : la CI signe avec la clé de secours, puis une coquille sans la principale est publiée.
export const CLES: Record<string, string> = {
  principale: '3aZJMqYcJkSqcpHb4evaONsD8QWwLiuhMClrc6h6cps=',
  secours: 'hrc0jZKHiggoYsGWrG9xnkCS9O9D7pteIYAUHqRVVHo=',
};
