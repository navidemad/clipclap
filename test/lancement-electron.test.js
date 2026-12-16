// @vitest-environment node
import { expect, test, vi } from 'vitest';
import { attendreStudio } from './electron/lancement.mjs';

test('si la page ne démarre pas, libérer le profil Windows et signaler la cause sans attendre la fin du job', async () => {
  const cause = new Error('Délai de démarrage dépassé');
  const page = {
    on: vi.fn(),
    getByRole: () => ({
      waitFor: async () => {
        throw cause;
      },
    }),
    locator: () => ({ innerText: async () => 'Initialisation' }),
  };
  const app = { firstWindow: async () => page, close: vi.fn() };
  await expect(attendreStudio(app, 'liaison')).rejects.toMatchObject({ cause, message: expect.stringContaining('Initialisation') });
  expect(app.close).toHaveBeenCalledOnce();
});
