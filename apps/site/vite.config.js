import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: {
    port: 4321,
    host: true,
  },
  build: {
    outDir: 'dist',
    target: 'es2022',
  },
});
