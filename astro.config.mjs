import { defineConfig } from 'astro/config';

const productionSite = process.env.PUBLIC_SITE_URL ?? 'https://alex-rivera.com';

export default defineConfig({
  site: productionSite,
  output: 'static',
  // Preserve HTML whitespace between inline elements after migrating to Astro 7.
  compressHTML: true,
  vite: {
    server: { fs: { deny: ['.env', '.env.*', '*.{crt,pem,key}', '**/.git/**', '**/server/private/**', '**/.nexo/**', '**/*.sqlite*'] } },
  },
  build: {
    assets: '_assets',
  },
  server: {
    host: '127.0.0.1',
  },
});
