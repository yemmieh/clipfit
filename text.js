// Draws the words people put on a video. Positions and sizes are shares of the picture,
// so the same text works at any size. Used by the preview and the finished file alike.
(function (root) {
  const FONT = 'system-ui, Roboto, "Helvetica Neue", Arial, sans-serif';
  const layers = new Map();

  // Black goes with light colors and white with dark ones.
  const against = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    return r * 0.3 + g * 0.59 + b * 0.11 > 110 ? '#000000' : '#ffffff';
  };

  // Splits text into lines that fit. measure(line) gives a width in pixels.
  function wrap(text, room, measure) {
    const lines = [];
    for (const typed of text.split('\n')) {
      let line = '';
      for (let word of typed.split(/\s+/)) {
        const longer = line ? `${line} ${word}` : word;
        if (measure(longer) <= room) { line = longer; continue; }
        if (line) lines.push(line);
        // A word wider than the picture is broken wherever it has to be.
        while (measure(word) > room && [...word].length > 1) {
          const letters = [...word];
          let n = letters.length - 1;
          while (n > 1 && measure(letters.slice(0, n).join('')) > room) n--;
          lines.push(letters.slice(0, n).join(''));
          word = letters.slice(n).join('');
        }
        line = word;
      }
      lines.push(line);
    }
    return lines;
  }

  function layer(t, W, H) {
    const key = JSON.stringify([t.text, t.size, t.style, t.color, W, H]);
    let c = layers.get(key);
    if (c) return c;
    c = document.createElement('canvas');
    let ctx = c.getContext('2d');
    const px = Math.max(6, (Math.min(W, H) * t.size) / 100);
    const font = `800 ${px}px ${FONT}`;
    ctx.font = font;
    const lines = wrap(t.text.trim(), W * 0.9, (s) => ctx.measureText(s).width);
    const pad = px * 0.35;
    const step = px * 1.2;
    c.width = Math.ceil(Math.max(...lines.map((l) => ctx.measureText(l).width)) + pad * 2);
    c.height = Math.ceil(lines.length * step + pad * 2);
    ctx = c.getContext('2d');
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    const back = against(t.color);
    if (t.style === 'box') { ctx.fillStyle = back; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(0, 0, c.width, c.height, px * 0.25); else ctx.rect(0, 0, c.width, c.height); ctx.fill(); }
    lines.forEach((l, i) => {
      const x = c.width / 2;
      const y = pad + step * (i + 0.5);
      if (t.style === 'outline') { ctx.strokeStyle = back; ctx.lineWidth = px * 0.2; ctx.strokeText(l, x, y); }
      if (t.style === 'plain') { ctx.shadowColor = back === '#000000' ? '#0009' : '#fff9'; ctx.shadowBlur = px * 0.15; }
      ctx.fillStyle = t.color;
      ctx.fillText(l, x, y);
    });
    if (layers.size > 60) layers.clear();
    layers.set(key, c);
    return c;
  }

  const showing = (t, time, end) => !!t.text.trim() && time >= t.a - 0.001 && (time < t.b || t.b >= end);
  const bounds = (t, W, H) => { const c = layer(t, W, H); return { x: t.x * W - c.width / 2, y: t.y * H - c.height / 2, w: c.width, h: c.height }; };

  // Puts every text that belongs at `time` onto the picture. `picked` gets a dashed frame.
  function draw(ctx, texts, time, end, picked) {
    const { width: W, height: H } = ctx.canvas;
    for (const t of texts) {
      if (!showing(t, time, end)) continue;
      const b = bounds(t, W, H);
      ctx.drawImage(layer(t, W, H), Math.round(b.x), Math.round(b.y));
      if (t !== picked) continue;
      ctx.save();
      ctx.lineWidth = Math.max(2, W / 250);
      ctx.setLineDash([W / 50, W / 80]);
      ctx.strokeStyle = '#fff';
      ctx.strokeRect(b.x, b.y, b.w, b.h);
      ctx.restore();
    }
  }

  // The topmost text under a point, with some slack for fingertips.
  function hit(texts, x, y, W, H, time, end) {
    const slack = W / 25;
    return texts.findLast((t) => { if (!showing(t, time, end)) return false; const b = bounds(t, W, H); return x > b.x - slack && x < b.x + b.w + slack && y > b.y - slack && y < b.y + b.h + slack; });
  }

  const api = { draw, hit, wrap, showing };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Words = api;
})(globalThis);
