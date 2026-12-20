// Le processus AOT ne partage ni le fetch d’Electron ni les règles DNS de Chromium.
globalThis.fetch = async (url) => {
  if (url !== 'https://api.apify.com/v2/key-value-stores/demo/records/radar-12345678901234567890123456789012?signature=exemple')
    throw new Error('Hors ligne');
  return Response.json({
    date: '2026-01-02T00:00:00.000Z',
    profiles: { exemple: 'ES', autre: 'FR' },
    rows: [
      {
        auteur: 'exemple',
        video: '7700000000000000001',
        publication: '2026-01-01T10:00:00.000Z',
        releve: '2026-01-01T13:00:00.000Z',
        vues: 190,
        likes: 5,
        partages: 1,
        depuis: '2026-01-01T11:30:00.000Z',
        avant: 100,
        legende: 'La guerra de las frutas #frutas',
        accroche: '¡Que empiece la guerra!',
      },
    ],
  });
};
await import('../../scripts/acp/services.mjs');
