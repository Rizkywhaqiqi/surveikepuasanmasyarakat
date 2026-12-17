import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { mkdirSync, copyFileSync, existsSync, rmSync } from 'node:fs';

const repo = fileURLToPath(new URL('../../', import.meta.url));
const publicDir = fileURLToPath(new URL('./.pilot-public/', import.meta.url));
// Do not copy generated Next.js HTML (survei.html, admin/login.html), which
// could shadow SPA routes. Only publish the original required static assets.
rmSync(publicDir, { recursive: true, force: true });
mkdirSync(publicDir, { recursive: true });
for (const file of ['logo-kayong-utara.webp', 'survey-hero.svg', 'survey-mark.svg', '_headers']) {
  const source = path.join(repo, 'public', file);
  if (file === '_headers' && !existsSync(source)) continue;
  copyFileSync(source, path.join(publicDir, file));
}
export default defineConfig({
  publicDir,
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
