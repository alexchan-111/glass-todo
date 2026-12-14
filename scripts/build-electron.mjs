import { build } from 'esbuild';
import { mkdirSync } from 'node:fs';

mkdirSync('dist-electron', { recursive: true });

await Promise.all([
  build({
    entryPoints: ['src/main/main.ts'],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node22',
    outfile: 'dist-electron/main.cjs',
    external: ['electron', 'koffi'],
    sourcemap: false,
  }),
  build({
    entryPoints: ['src/preload/preload.ts'],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node22',
    outfile: 'dist-electron/preload.cjs',
    external: ['electron'],
    sourcemap: false,
  }),
]);

console.log('Built Electron main and preload bundles.');
