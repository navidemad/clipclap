if (globalThis.window)
  Reflect.set(window, 'studio', {
    liaison: {
      demander: () => {
        throw new Error('Liaison absente');
      },
    },
    stockage: { lire: async () => ({}), ecrire: async () => {}, retirer: async () => {} },
    notifier: async () => {},
  });
