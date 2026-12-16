import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vitest/config';

import { WxtVitest } from 'wxt/testing/vitest-plugin';

// happy-dom fournit le DOMParser dont le lecteur de package a besoin
export default defineConfig({
  plugins: [WxtVitest(), svelte({ configFile: false })],
  resolve: { conditions: ['browser'] },
  test: { environment: 'happy-dom', include: ['test/**/*.test.{js,ts}', 'src/**/*.test.ts'] },
});
