// Exports final_3d_explainer.mp4: headless Chromium at 1080x1920 steps window.seekTo(frame / fps) through the
// whole voiceover, screenshots each frame (HUD hidden) and pipes the frames into FFmpeg, then adds the audio.
//   node render.js                      -> final_3d_explainer.mp4 (60 fps, 1080x1920)
//   node render.js --fps 20 --scale 0.5 --out draft.mp4   -> quick low-res draft
//   --workers N renders N frame ranges in parallel (default 2), --from/--to seconds for a partial render.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from './serve.mjs';

const ROOT = dirname(fileURLToPath(import.meta.url));
process.chdir(ROOT);
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch {
  console.error('Playwright not found. Install it with: npm i -D playwright && npx playwright install chromium'); process.exit(1);
}
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const FPS = +arg('fps', 60), SCALE = +arg('scale', 1), WORKERS = +arg('workers', 2);
const OUT = arg('out', 'final_3d_explainer.mp4');
const { duration } = JSON.parse(readFileSync('src/timeline.json', 'utf8'));
const t0 = +arg('from', 0), t1 = Math.min(+arg('to', duration), duration);
const first = Math.round(t0 * FPS), total = Math.ceil(t1 * FPS);
const PORT = 5190 + Math.floor(Math.random() * 400);
const W = Math.round(1080 * SCALE / 2) * 2, H = Math.round(1920 * SCALE / 2) * 2;
const TMP = join(ROOT, 'frames'); rmSync(TMP, { recursive: true, force: true }); mkdirSync(TMP, { recursive: true });

function ffmpeg(args) {
  const p = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: ['pipe', 'inherit', 'inherit'] });
  p.done = new Promise((ok, bad) => p.on('close', (c) => (c === 0 ? ok() : bad(new Error(`ffmpeg exited ${c}`)))));
  return p;
}

const server = await serve(PORT);
// one browser per worker: pages in the same browser share a single drawing process and would wait for each other
const launch = () => chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const started = Date.now(); let doneFrames = 0, loading = Promise.resolve();

async function worker(w, a, b) {
  const browser = await launch(), page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.error('[page]', e.message));
  // load one page at a time: building the scene and compiling shaders is heavy on a CPU-only machine
  const load = loading.then(async () => { await page.goto(`http://localhost:${PORT}/?render=1${SCALE < 1 ? `&rs=${SCALE}` : ''}`, { timeout: 180000 }); await page.evaluate(() => window.__ready); });
  loading = load.catch(() => {}); await load;
  const seg = join(TMP, `seg_${String(w).padStart(2, '0')}.mp4`);
  const enc = ffmpeg(['-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', '-',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '16', '-pix_fmt', 'yuv420p', '-r', String(FPS), seg]);
  for (let f = a; f < b; f++) {
    await page.evaluate((s) => window.seekTo(s), f / FPS);
    const jpg = await page.screenshot({ type: 'jpeg', quality: 95 });
    if (!enc.stdin.write(jpg)) await new Promise((r) => enc.stdin.once('drain', r));
    if (++doneFrames % 60 === 0 || doneFrames === total - first) {
      const el = (Date.now() - started) / 1000, rate = doneFrames / el;
      process.stdout.write(`\r${doneFrames}/${total - first} frames  ${rate.toFixed(2)} fps  ~${Math.round((total - first - doneFrames) / rate / 60)} min left   `);
    }
  }
  enc.stdin.end(); await enc.done; await browser.close();
  return seg;
}

const n = Math.max(1, Math.min(WORKERS, total - first)), per = Math.ceil((total - first) / n);
const segs = await Promise.all(Array.from({ length: n }, (_, w) => worker(w, first + w * per, Math.min(total, first + (w + 1) * per))));
server.close();

writeFileSync(join(TMP, 'list.txt'), segs.map((s) => `file '${s}'`).join('\n'));
const mux = ffmpeg(['-f', 'concat', '-safe', '0', '-i', join(TMP, 'list.txt'), '-ss', String(t0), '-t', String(t1 - t0), '-i', 'soundtrack.wav',
  '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', OUT]);
mux.stdin.end(); await mux.done;
rmSync(TMP, { recursive: true, force: true });
console.log(`\nwrote ${OUT} in ${((Date.now() - started) / 60000).toFixed(1)} min`);
