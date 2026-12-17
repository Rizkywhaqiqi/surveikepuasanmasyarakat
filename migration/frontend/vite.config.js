import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const repo = fileURLToPath(new URL('../../', import.meta.url));
export default defineConfig({
  publicDir: path.join(repo, 'public'),
  resolve: {
    alias: { '@': repo },
    dedupe: ['react', 'react-dom'],
  },
  esbuild: { jsx: 'automatic' },
  css: { postcss: repo },
  server: {
    fs: { allow: [repo] },
    proxy: { '/api': { target: 'http://127.0.0.1:8787' } },
  },
});
