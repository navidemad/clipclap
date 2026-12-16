/* Faux chrome.* pour afficher les pages de l'extension hors de Chrome (aperçu et captures).
   Les onglets pilotés, les téléchargements et les notifications ne font rien : ce qu'ils touchent
   se vérifie dans l'extension chargée. */
(() => {
  const store = {};
  const ev = () => ({ addListener() {}, removeListener() {} });
  window.chrome = {
    runtime: { getURL: (p) => `/${String(p).replace(/^\//, '')}`, onMessage: ev(), id: 'preview' },
    storage: {
      local: {
        get: async (k) => {
          const o = {};
          for (const x of [].concat(k || Object.keys(store))) if (x in store) o[x] = store[x];
          return o;
        },
        set: async (o) => Object.assign(store, o),
        remove: async (k) => {
          for (const x of [].concat(k)) delete store[x];
        },
      },
    },
    tabs: {
      query: async () => [],
      create: async () => ({ id: 1 }),
      get: async () => null,
      update: async () => ({}),
      reload: async () => {},
      sendMessage: async () => null,
      getCurrent: async () => null,
      remove: async () => {},
      onUpdated: ev(),
    },
    windows: { update: async () => {} },
    downloads: {
      download: async ({ filename }) => filename,
      search: async ({ id }) => [{ filename: `/demo/${id}`, state: 'complete', exists: true }],
    },
    notifications: { create: () => {} },
  };
})();
