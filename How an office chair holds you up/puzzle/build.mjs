// node puzzle/build.mjs -> puzzle/site/: everything the page needs, ready to publish
import { build } from 'esbuild'; import { cpSync, mkdirSync, copyFileSync, statSync } from 'node:fs'; import { dirname } from 'node:path'; import { fileURLToPath } from 'node:url';
process.chdir(dirname(fileURLToPath(import.meta.url))); mkdirSync('site', { recursive: true });
await build({ absWorkingDir: process.cwd(), entryPoints: ['src/puzzle.js'], bundle: true, minify: true, format: 'esm', outfile: 'site/puzzle.js', target: 'es2021', logLevel: 'warning' });
copyFileSync('index.html', 'site/index.html'); cpSync('clips', 'site/clips', { recursive: true }); for (const f of ['montserrat-800', 'inter-400', 'inter-600']) copyFileSync(`../assets/fonts/${f}.woff2`, `site/${f}.woff2`);
console.log(`puzzle.js ${(statSync('site/puzzle.js').size / 1024) | 0} KB`);
