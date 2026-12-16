import { chromeDeBureau } from '../src/lib/platform/electron';

// Les tests qui utilisent des services du bureau installent leur propre double.
Reflect.set(globalThis, 'chrome', chromeDeBureau({}));
if (globalThis.window)
  Reflect.set(window, 'studio', {
    stockage: { lire: async () => ({}), ecrire: async () => {}, retirer: async () => {} },
    notifier: async () => {},
  });
