import { defineConfig } from 'astro/config';
import svelte from '@astrojs/svelte';

// GitHub Pages project site: Benthic-Systems.github.io/ANIMUSPHERE.
// `site` + `base` + static output from day one — without `base`, project-site assets 404.
export default defineConfig({
  site: 'https://benthic-systems.github.io',
  base: '/ANIMUSPHERE',
  output: 'static',
  integrations: [svelte()],
});
