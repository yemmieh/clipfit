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

  // Pick the best size, smoothness and, only if it must, speed for a GIF of `seconds`
  // that has to fit in `bytes`, when each pixel of each frame costs about `cost` bytes.
  const LONG = [200, 600];
  const FPS = [7, 15];
  const FRAMES = 500; // LinkedIn takes no more, and phones struggle past it
  function planGif({ seconds, ratio, bytes, cost, keepSpeed, maxLong = LONG[1] }) {
    const size = (q) => {
      const long = Math.min(maxLong, LONG[0] + (LONG[1] - LONG[0]) * q);
      const w = Math.max(2, Math.round(ratio >= 1 ? long : long * ratio));
      const h = Math.max(2, Math.round(ratio >= 1 ? long / ratio : long));
      return { w, h };
    };
    for (let q = 1; q >= 0; q -= 0.02) {
      const { w, h } = size(q);
      const delay = Math.round(100 / (FPS[0] + (FPS[1] - FPS[0]) * q));
      const frames = Math.max(1, Math.round((seconds * 100) / delay));
      if (frames <= FRAMES && frames * w * h * cost <= bytes) return { w, h, delay, frames, speed: 1, q };
    }
    // Too long for normal speed. Keep it big enough to see (about 320 on the long side)
    // where the room allows, then give what's left to the number of frames, then to size.
    const room = bytes / cost;
    const seen = size(0.3);
    let frames = Math.min(FRAMES, Math.max(120, Math.floor(room / (seen.w * seen.h))));
    let q = 1;
    while (q > 0 && size(q).w * size(q).h * frames > room) q = Math.max(0, q - 0.02);
    const { w, h } = size(q);
    frames = Math.max(2, Math.min(frames, Math.floor(room / (w * h))));
    const normal = Math.round(100 / FPS[0]);
    if (keepSpeed) return { w, h, delay: Math.max(normal, Math.round((seconds * 100) / frames)), frames, speed: 1, q };
    return { w, h, delay: normal, frames, speed: Math.max(1, (seconds * 100) / (frames * normal)), q };
  }

  const api = { keptParts, total, place, sourceTime, fitBox, dragBox, planGif };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Core = api;
})(globalThis);
