import { expect, test, vi } from 'vitest';
import { get, openDB, put } from '../src/lib/db';

test('un échec ou un abandon ne confirme jamais un fichier et une lecture en erreur ne signifie pas absent', async () => {
  const q = {};
  const req = { error: new Error('lecture') };
  const tx = { error: new Error('disque'), objectStore: () => ({ put: () => {}, get: () => req }) };
  vi.stubGlobal('indexedDB', { open: () => q });
  try {
    const opening = openDB();
    q.result = { transaction: () => tx };
    q.onsuccess();
    await opening;
    const write = put('media', 'k', 1);
    tx.onerror({ target: tx });
    await expect(write).rejects.toThrow('disque');
    const abort = put('media', 'k', 2);
    tx.onabort();
    await expect(abort).rejects.toThrow('disque');
    const read = get('media', 'k');
    req.onerror();
    await expect(read).rejects.toThrow('lecture');
  } finally {
    vi.unstubAllGlobals();
  }
});
