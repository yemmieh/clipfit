// Builds a GIF away from the page, one frame at a time, steering its size as it goes.
import { GIFEncoder, quantize } from './vendor/gifenc.js';

const BAYER = [0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22,
  3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21].map((v) => (v + 0.5) / 64 - 0.5);
const near = new Int16Array(65536);

let gif, w, h, base, left, budget, k, first;

// k runs from 0 (finest: every change kept, smooth shading) to 1 (smallest file).
function add(rgba, delay) {
  const start = gif.bytesView().length;
  const slack = k * 60;
  const mix = 26 * Math.max(0, 1 - k / 0.7);
  const colors = k < 0.6 ? 255 : Math.round(255 - ((k - 0.6) / 0.4) * 190);
  const fresh = new Uint32Array(w * h);
  let n = 0;
  for (let i = 0, p = 0; p < w * h; i += 4, p++) {
    if (first || Math.abs(rgba[i] - base[i]) + Math.abs(rgba[i + 1] - base[i + 1]) + Math.abs(rgba[i + 2] - base[i + 2]) > slack) fresh[n++] = p;
  }
  // A sample of the pixels is enough to choose the colours, and far quicker.
  const every = Math.max(1, Math.floor(n / 24000)) | 1;
  const some = new Uint8Array(Math.max(1, Math.ceil(n / every)) * 4).fill(255);
  for (let j = 0, o = 0; j < n; j += every, o += 4) { const i = fresh[j] * 4; some[o] = rgba[i]; some[o + 1] = rgba[i + 1]; some[o + 2] = rgba[i + 2]; }
  const palette = quantize(some, colors, { format: 'rgb444' });
  const clear = palette.length;
  const index = new Uint8Array(w * h).fill(clear);
  near.fill(-1);
  for (let j = 0; j < n; j++) {
    const p = fresh[j];
    const i = p * 4;
    const d = mix * BAYER[(((p / w) | 0) & 7) * 8 + ((p % w) & 7)];
    const r = Math.min(255, Math.max(0, rgba[i] + d));
    const g = Math.min(255, Math.max(0, rgba[i + 1] + d));
    const b = Math.min(255, Math.max(0, rgba[i + 2] + d));
    const key = ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3);
    if (near[key] < 0) {
      let least = Infinity;
      for (let c = 0; c < clear; c++) {
        const q = palette[c];
        const dist = 2 * (q[0] - r) ** 2 + 4 * (q[1] - g) ** 2 + 3 * (q[2] - b) ** 2;
        if (dist < least) { least = dist; near[key] = c; }
      }
    }
    index[p] = near[key];
    base[i] = rgba[i]; base[i + 1] = rgba[i + 1]; base[i + 2] = rgba[i + 2];
  }
  gif.writeFrame(index, w, h, { palette: [...palette, [0, 0, 0]], delay: delay * 10, transparent: !first, transparentIndex: clear, dispose: 1 });
  first = false;
  const size = gif.bytesView().length;
  left--;
  if (budget && left > 0) {
    // Steer so that the frames still to come share what is left of the budget.
    const aim = Math.max(1, (budget - size) / left);
    k = Math.min(1, Math.max(0, k + Math.min(0.5, 0.18 + 2 / left) * Math.log(Math.max(1, size - start) / aim)));
  }
  return size;
}

onmessage = ({ data: m }) => {
  try {
    if (m.start) {
      ({ w, h, frames: left, budget, k } = m.start);
      gif = GIFEncoder();
      base = new Uint8Array(w * h * 4);
      first = true;
    } else if (m.frame) {
      postMessage({ size: add(new Uint8Array(m.frame), m.delay), k });
    } else {
      gif.finish();
      const bytes = gif.bytes();
      gif = base = null;
      postMessage({ bytes }, [bytes.buffer]);
    }
  } catch (e) { postMessage({ error: String(e) }); }
};
