import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

// GitHub Pages serves the site from /connect-4-vue/. `vite preview` uses the
// same base as the build so the preview matches the deployed site.
export default defineConfig(({ command, isPreview }) => ({
  base: command === 'build' || isPreview ? '/connect-4-vue/' : '/',
  plugins: [vue()],
  worker: {
    format: 'es',
  },
}));
