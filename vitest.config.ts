import { resolve } from 'node:path';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [svelte({ configFile: false })],
  resolve: { alias: { '@': resolve('src') }, conditions: ['browser'] },
  test: { environment: 'happy-dom', setupFiles: ['test/adaptateur.js'], include: ['test/**/*.test.{js,ts}', 'src/**/*.test.ts'] },
});
