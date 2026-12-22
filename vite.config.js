import { defineConfig } from 'vite';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { VERSION } from './src/version.js';
// After the build, write the version and the full file list into the service worker, so the game works offline after one visit.
const offline = { name: 'offline', apply: 'build', closeBundle() {
  const files = readdirSync('dist', { recursive: true, withFileTypes: true }).filter(f => f.isFile() && f.name !== 'sw.js' && !f.name.endsWith('.woff')).map(f => './' + `${f.parentPath}/${f.name}`.replace(/^dist\//, ''));
  writeFileSync('dist/sw.js', readFileSync('dist/sw.js', 'utf8').replace('__CACHE__', 'cage-five-' + VERSION).replace("['__FILES__']", JSON.stringify(['./', ...files])));
} };
export default defineConfig({ base: './', plugins: [offline], build: { chunkSizeWarningLimit: 900 } });
