// DOM overlays drawn over the WebGL canvas: word-synced captions and floating callout labels.
// Both are pure functions of time T, so a frame at T always looks the same (needed for rendering).
import * as THREE from 'three';

const clamp01 = (x) => Math.min(1, Math.max(0, x));
export const smooth = (a, b, t) => { if (b <= a) return t >= a ? 1 : 0; const x = clamp01((t - a) / (b - a)); return x * x * (3 - 2 * x); };
const easeOutBack = (x) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };

// ---------- captions: 2-3 words at a time, active word highlighted ----------
export function buildCaptions(el, words) {
  const chunks = []; let cur = [];
  words.forEach((w, i) => {
    const prev = words[i - 1];
    if (cur.length && (cur.length >= 3 || /[.,!?;:]$/.test(prev.word) || w.start - prev.end > 0.35)) { chunks.push(cur); cur = []; }
    cur.push(w);
  });
  if (cur.length) chunks.push(cur);
  // merge a lone trailing word into the previous chunk when that keeps it at 3 words or fewer
  for (let k = chunks.length - 1; k > 0; k--) {
    if (chunks[k].length === 1 && chunks[k - 1].length < 3 && !/[.,!?;:]$/.test(chunks[k - 1][chunks[k - 1].length - 1].word)) {
      chunks[k - 1].push(...chunks[k]); chunks.splice(k, 1);
    }
  }
  chunks.forEach((c, k) => {
    c.start = c[0].start;
    const next = chunks[k + 1];
    c.end = next ? Math.min(next[0].start, c[c.length - 1].end + 0.6) : c[c.length - 1].end + 0.8;
  });
  let shown = -2, spans = [];
  return (T) => {
    let k = -1;
    for (let i = 0; i < chunks.length; i++) if (T >= chunks[i].start && T < chunks[i].end) { k = i; break; }
    if (k !== shown) {
      el.textContent = ''; spans = [];
      if (k >= 0) for (const w of chunks[k]) {
        const s = document.createElement('span'); s.className = 'w';
        s.textContent = w.word.replace(/[.,!?;:"]+$/g, '').replace(/^"+/, '');
        el.appendChild(s); spans.push(s);
      }
      shown = k;
    }
    if (k < 0) { el.style.opacity = 0; return; }
    const c = chunks[k];
    c.forEach((w, j) => { const nx = c[j + 1] ? c[j + 1].start : c.end; spans[j].classList.toggle('on', T >= w.start - 0.02 && T < nx); });
    const p = clamp01((T - c.start) / 0.16);
    el.style.opacity = clamp01(p * 2);
    el.style.transform = `scale(${0.88 + 0.12 * easeOutBack(p)})`;
  };
}

// ---------- callout labels: dot on the part, thin white leader, bold title + light sub-line ----------
const SAFE = { left: 56, right: 1080 - 56, top: 150, bottom: 1920 * 0.69 };
export class Labels {
  constructor(root, svg) { this.root = root; this.svg = svg; this.items = []; this.v = new THREE.Vector3(); }
  add({ text, sub = '', anchor, tIn, tOut, dx = 160, dy = -150 }) {
    const dot = document.createElement('div'); dot.className = 'dot'; this.root.appendChild(dot);
    const box = document.createElement('div'); box.className = 'lbl';
    box.innerHTML = `<div class="t"></div><div class="s"></div>`;
    box.querySelector('.t').textContent = text; box.querySelector('.s').textContent = sub;
    this.root.appendChild(box);
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
    line.setAttribute('fill', 'none'); line.setAttribute('stroke', 'rgba(255,255,255,0.92)'); line.setAttribute('stroke-width', '2.5');
    line.setAttribute('stroke-linecap', 'round'); line.setAttribute('stroke-linejoin', 'round');
    this.svg.appendChild(line);
    this.items.push({ dot, box, line, anchor, tIn, tOut, dx, dy, w: 0 });
  }
  update(T, camera) {
    for (const it of this.items) {
      const vis = smooth(it.tIn, it.tIn + 0.3, T) * (1 - smooth(it.tOut - 0.3, it.tOut, T));
      if (vis <= 0.001) { it.dot.style.opacity = 0; it.box.style.opacity = 0; it.line.style.opacity = 0; continue; }
      const p = this.v.copy(typeof it.anchor === 'function' ? it.anchor(T) : it.anchor).project(camera);
      if (p.z > 1) { it.dot.style.opacity = 0; it.box.style.opacity = 0; it.line.style.opacity = 0; continue; }
      const x = (p.x + 1) / 2 * 1080, y = (1 - p.y) / 2 * 1920;
      if (!it.w) it.w = it.box.offsetWidth || 300;
      const right = it.dx >= 0;
      let lx = x + it.dx, ly = y + it.dy;
      lx = right ? Math.min(Math.max(lx, SAFE.left), SAFE.right - it.w) : Math.max(Math.min(lx, SAFE.right), SAFE.left + it.w);
      ly = Math.min(Math.max(ly, SAFE.top + 90), SAFE.bottom);
      const ex = right ? lx + it.w : lx - it.w;
      // the leader draws on: anchor -> elbow -> underline
      const pts = [[x, y], [lx, ly], [ex, ly]];
      const len = Math.hypot(lx - x, ly - y) + it.w;
      const draw = smooth(it.tIn, it.tIn + 0.45, T);
      it.line.setAttribute('points', pts.map((q) => q.join(',')).join(' '));
      it.line.style.strokeDasharray = `${len}`; it.line.style.strokeDashoffset = `${len * (1 - draw)}`;
      it.line.style.opacity = vis;
      const pop = smooth(it.tIn, it.tIn + 0.2, T);
      it.dot.style.left = `${x}px`; it.dot.style.top = `${y}px`; it.dot.style.opacity = vis;
      it.dot.style.transform = `scale(${0.4 + 0.6 * pop})`;
      it.box.style.left = `${right ? lx : lx - it.w}px`; it.box.style.top = `${ly - 10}px`;
      it.box.style.transform = 'translateY(-100%)';
      it.box.style.opacity = smooth(it.tIn + 0.15, it.tIn + 0.5, T) * (1 - smooth(it.tOut - 0.3, it.tOut, T));
    }
  }
}
