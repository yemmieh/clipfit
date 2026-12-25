// The sums behind trimming, cropping and GIF sizing. No DOM here, so Node can test it.
(function (root) {
  // The parts of the video that stay, in order: from..to with every cut taken out.
  function keptParts(from, to, cuts) {
    let parts = [[from, to]];
    for (const { a, b } of cuts) parts = parts.flatMap(([s, e]) => (b <= s || a >= e ? [[s, e]] : [[s, a], [b, e]].filter(([x, y]) => y - x > 0.01)));
    return parts;
  }
  const total = (parts) => parts.reduce((n, [s, e]) => n + e - s, 0);

  // Where the stretch t..t+d lands once the kept parts are joined up.
  // `off` is how far into the stretch each piece begins.
  function place(parts, t, d) {
    const out = [];
    let before = 0;
    for (const [s, e] of parts) {
      const a = Math.max(s, t);
      const b = Math.min(e, t + d);
      if (b - a > 1e-6) out.push({ at: before + a - s, off: a - t, len: b - a, first: a === s, last: b === e });
      before += e - s;
    }
    return out;
  }

  // The moment in the original video shown at time u of the joined-up one.
  function sourceTime(parts, u) {
    for (const [s, e] of parts) {
      if (u < e - s) return s + u;
      u -= e - s;
    }
    return parts.at(-1)[1] - 0.001;
  }

  // Shares the kept parts out over several videos of `size` seconds each, in order.
  function splitParts(parts, size) {
    const all = total(parts);
    const n = Math.max(1, Math.ceil(all / size - 1e-6));
    // A last piece too short to watch is avoided by making every piece the same length.
    const each = n > 1 && all - (n - 1) * size < 3 ? all / n : size;
    return Array.from({ length: n }, (_, i) => {
      const [lo, hi] = [i * each, i === n - 1 ? all : (i + 1) * each];
      let before = 0;
      const out = [];
      for (const [s, e] of parts) {
        const a = Math.max(s, s + lo - before);
        const b = Math.min(e, s + hi - before);
        if (b - a > 1e-3) out.push([a, b]);
        before += e - s;
      }
      return out;
    });
  }

  // Biggest box of a given shape in a W x H picture, around the middle of `old`.
  function fitBox(W, H, ratio, old) {
    if (!ratio) return old || { x: 0, y: 0, w: W, h: H };
    const w = Math.min(W, H * ratio);
    const h = w / ratio;
    const cx = old ? old.x + old.w / 2 : W / 2;
    const cy = old ? old.y + old.h / 2 : H / 2;
    return { x: Math.min(Math.max(0, cx - w / 2), W - w), y: Math.min(Math.max(0, cy - h / 2), H - h), w, h };
  }

  // Drag the box, or one of its handles ('n', 'se' and so on), by dx, dy.
  function dragBox(box, handle, dx, dy, W, H, ratio, min) {
    if (handle === 'move') return { ...box, x: Math.min(Math.max(0, box.x + dx), W - box.w), y: Math.min(Math.max(0, box.y + dy), H - box.h) };
    const left = handle.includes('w');
    const up = handle.includes('n');
    const sideways = left || handle.includes('e');
    const upright = up || handle.includes('s');
    const roomW = left ? box.x + box.w : W - box.x;
    const roomH = up ? box.y + box.h : H - box.y;
    const clamp = (v, room) => Math.min(Math.max(v, Math.min(min, room)), room);
    let w = sideways ? clamp(box.w + (left ? -dx : dx), roomW) : box.w;
    let h = upright ? clamp(box.h + (up ? -dy : dy), roomH) : box.h;
    if (ratio) {
      w = Math.min(Math.max(w, h * ratio), roomW, roomH * ratio);
      h = w / ratio;
    }
    return { x: left ? box.x + box.w - w : box.x, y: up ? box.y + box.h - h : box.y, w, h };
  }

  // Pick the best size and smoothness, and only if it must a faster speed, for a GIF of
  // `seconds` that should fill `bytes`, when each pixel of each frame costs about `cost` bytes.
  // W x H is the picture's own size and fps its own rate: going past those adds nothing.
  function planGif({ seconds, W, H, fps = 30, bytes, cost, keepSpeed, maxFrames = 500, maxPixels = 300e6 }) {
    const box = Math.min(1, 1280 / W, 1080 / H); // X takes nothing bigger
    const top = Math.max(W, H) * box;
    const low = Math.min(200, top);
    const size = (q) => {
      const k = (low + (top - low) * q) / Math.max(W, H);
      return { w: Math.max(2, Math.round(W * k)), h: Math.max(2, Math.round(H * k)) };
    };
    const quickest = Math.max(3, Math.round(100 / fps));
    const room = Math.min(bytes / cost, maxPixels);
    for (let q = 1; q > -0.001; q -= 0.01) {
      const { w, h } = size(q);
      const delay = Math.max(quickest, Math.round(100 / (7 + 27 * q)));
      const frames = Math.max(1, Math.round((seconds * 100) / delay));
      if (frames <= maxFrames && frames * w * h <= room) return { w, h, delay, frames, speed: 1, q, long: false };
    }
    // Too long for normal speed. Keep it big enough to see (about 320 on the long side)
    // where the room allows, then give what's left to the number of frames, then to size.
    const seen = size(Math.min(1, Math.max(0, (320 - low) / Math.max(1, top - low))));
    let frames = Math.min(maxFrames, Math.max(120, Math.floor(room / (seen.w * seen.h))));
    let q = 1;
    while (q > 0 && size(q).w * size(q).h * frames > room) q = Math.max(0, q - 0.01);
    const { w, h } = size(q);
    frames = Math.max(2, Math.min(frames, Math.floor(room / (w * h))));
    const normal = 14;
    if (keepSpeed) return { w, h, delay: Math.max(normal, Math.round((seconds * 100) / frames)), frames, speed: 1, q, long: true };
    return { w, h, delay: normal, frames, speed: Math.max(1, (seconds * 100) / (frames * normal)), q, long: true };
  }

  // Changes how fast sound plays without changing its pitch (the WSOLA method): it lays short
  // overlapping pieces closer together or further apart, lining up their waves as it goes.
  function stretcher(channels, rate, speed) {
    const H = Math.round(rate * 0.02);
    const S = Math.round(rate * 0.01);
    let buf = Array.from({ length: channels }, () => new Float32Array(0));
    let base = 0; // how much input has been thrown away
    let got = 0;
    let made = 0;
    let step = 0;
    let prev = -H;
    const end = () => base + buf[0].length;
    const append = (planes) => {
      buf = buf.map((old, c) => { const n = new Float32Array(old.length + planes[c].length); n.set(old); n.set(planes[c], old.length); return n; });
    };
    const score = (x, p, q, skip) => {
      let dot = 0;
      let power = 1e-9;
      for (let i = 0; i < H; i += skip) { const v = x[p + i]; dot += v * x[q + i]; power += v * v; }
      return dot / Math.sqrt(power);
    };
    function run() {
      const chunks = [];
      for (;;) {
        const ideal = Math.round(step * H * speed);
        if (Math.max(ideal + S, prev + H) + H > end()) break;
        const x = buf[0];
        const next = prev + H - base;
        let best = ideal - base;
        if (step) {
          let top = -Infinity;
          const look = (from, to, by, skip) => {
            for (let p = Math.max(0, from); p <= to; p += by) { const v = score(x, p, next, skip); if (v > top) { top = v; best = p; } }
          };
          look(ideal - base - S, ideal - base + S, 4, 4);
          const near = best;
          top = -Infinity;
          look(near - 3, near + 3, 1, 2);
        }
        chunks.push(buf.map((ch) => {
          const out = new Float32Array(H);
          for (let i = 0; i < H; i++) { const w = step ? i / H : 1; out[i] = (step ? ch[next + i] * (1 - w) : 0) + ch[best + i] * w; }
          return out;
        }));
        prev = best + base;
        step++;
        const drop = Math.min(prev + H, Math.round(step * H * speed) - S) - base;
        if (drop > rate) { buf = buf.map((ch) => ch.slice(drop)); base += drop; }
      }
      return chunks;
    }
    const join = (chunks, limit = Infinity) => {
      const n = Math.min(limit, chunks.length * H);
      made += n;
      return Array.from({ length: channels }, (_, c) => { const out = new Float32Array(n); chunks.forEach((k, i) => { const at = i * H; if (at < n) out.set(at + H > n ? k[c].subarray(0, n - at) : k[c], at); }); return out; });
    };
    return {
      push(planes) { got += planes[0].length; append(planes); return join(run()); },
      flush() {
        const left = Math.max(0, Math.round(got / speed) - made);
        append(Array.from({ length: channels }, () => new Float32Array(Math.ceil(4 * H * Math.max(1, speed)) + 2 * S)));
        return join(run(), left);
      },
    };
  }

  // Light and color as one sum per channel: out = m[0]*r + m[1]*g + m[2]*b + m[3], on 0..1 values.
  // Each setting runs from -100 to 100, and 0 changes nothing.
  function colorMatrix({ brightness = 0, contrast = 0, color = 0, warmth = 0 }) {
    const light = 2 ** ((brightness / 100) * 0.9);
    const k = contrast > 0 ? 1 + contrast / 100 : 1 + (contrast / 100) * 0.7;
    const s = 1 + color / 100;
    const tint = [1 + warmth * 0.002, 1 + warmth * 0.0003, 1 - warmth * 0.002];
    const luma = [0.2126, 0.7152, 0.0722];
    return tint.map((t, row) => [...luma.map((l, col) => (l * (1 - s) + (row === col ? s : 0)) * light * k * t), 0.5 * (1 - k) * t]);
  }

  const api = { keptParts, total, splitParts, place, sourceTime, fitBox, dragBox, planGif, stretcher, colorMatrix };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Core = api;
})(globalThis);
