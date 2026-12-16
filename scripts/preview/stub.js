// Les réglages de l'aperçu restent en mémoire, sans accès au bureau.
(() => {
  const store = {};
  window.studio = {
    stockage: {
      lire: async (k) => {
        const o = {};
        for (const x of [].concat(k ?? Object.keys(store))) if (Object.hasOwn(store, x)) o[x] = store[x];
        return o;
      },
      ecrire: async (o) => Object.assign(store, o),
      retirer: async (k) => {
        for (const x of [].concat(k)) delete store[x];
      },
    },
    notifier: async () => {},
  };
  window.chrome = {
    runtime: { id: 'preview' },
    downloads: {
      download: async ({ filename }) => filename,
      search: async ({ id }) => [{ filename: `/demo/${id}`, state: 'complete', exists: true }],
    },
  };
})();
