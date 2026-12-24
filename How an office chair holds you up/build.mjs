// Bundles src/ into dist/main.js, copies the fonts next to the page and makes the preview MP3.
import { build } from 'esbuild';
import { existsSync, mkdirSync, copyFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

process.chdir(dirname(fileURLToPath(import.meta.url)));
mkdirSync('assets/fonts', { recursive: true });
for (const [src, dst] of [
  ['@fontsource/montserrat/files/montserrat-latin-800-normal.woff2', 'montserrat-800.woff2'],
  ['@fontsource/inter/files/inter-latin-400-normal.woff2', 'inter-400.woff2'],
  ['@fontsource/inter/files/inter-latin-600-normal.woff2', 'inter-600.woff2'],
]) if (!existsSync(`assets/fonts/${dst}`)) copyFileSync(`node_modules/${src}`, `assets/fonts/${dst}`);
execFileSync('node', ['scripts/add_clicks.mjs'], { stdio: 'inherit' });                       // voiceover.wav + clicks -> soundtrack.wav
execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', 'soundtrack.wav', '-b:a', '160k', 'voiceover.mp3']);
await build({ entryPoints: ['src/main.js'], bundle: true, format: 'esm', outfile: 'dist/main.js', target: 'es2022', logLevel: 'warning' });
console.log('built dist/main.js');
