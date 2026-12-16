import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'wxt';

// Le manifeste est généré par WXT à partir de ce fichier et des entrypoints de src/entrypoints.
export default defineConfig({
  srcDir: 'src',
  // Fichiers servis tels quels : metaprompt, consigne Grok Imagine, icônes, Whisper (transformers.js)
  publicDir: 'src/public',
  modules: ['@wxt-dev/module-svelte'],
  vite: () => ({ plugins: [tailwindcss()] }),
  manifest: {
    name: 'Studio local — Brain Rot Story Drama',
    action: { default_title: 'Ouvrir le Studio local', default_icon: { 16: 'icon16.png', 48: 'icon48.png', 128: 'icon128.png' } },
    icons: { 16: 'icon16.png', 48: 'icon48.png', 128: 'icon128.png' },
    permissions: ['storage', 'downloads', 'tabs', 'unlimitedStorage', 'notifications', 'nativeMessaging'],
    // TikTok est lu par la liaison locale (scripts/acp/tiktok.mjs) : seul Whisper télécharge encore ses poids.
    host_permissions: ['https://huggingface.co/*', 'https://*.huggingface.co/*', 'https://*.hf.co/*'],
    // Whisper (transformers.js) compile son WebAssembly dans la page du studio
    content_security_policy: { extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'" },
  },
});
