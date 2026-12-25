{
  const $ = (id) => document.getElementById(id);
  // max = seconds. Where published limits differ, this is the shorter, safer one.
  const VIDEO = [
    { id: 'tiktok', name: 'TikTok', w: 1080, h: 1920, max: 600 },
    { id: 'reels', name: 'Instagram Reel', w: 1080, h: 1920, max: 180 },
    { id: 'story', name: 'Instagram Story', w: 1080, h: 1920, max: 60 },
    { id: 'feed', name: 'Instagram post', w: 1080, h: 1350, max: 180 },
    { id: 'status', name: 'WhatsApp Status', w: 720, h: 1280, max: 90 },
    { id: 'shorts', name: 'YouTube Short', w: 1080, h: 1920, max: 180 },
    { id: 'facebook', name: 'Facebook Reel', w: 1080, h: 1920, max: 90 },
    { id: 'x', name: 'X', w: 1280, h: 720, max: 140 },
    { id: 'square', name: 'Square', w: 1080, h: 1080 },
    { id: 'own', name: 'Keep my shape' },
  ];
  // mb = largest GIF the platform takes from a free account. X also limits frames and pixels.
  const GIF = [
    { id: 'x-web', name: 'X website', mb: 15, frames: 350 },
    { id: 'x-app', name: 'X phone app', mb: 5, frames: 350 },
    { id: 'whatsapp', name: 'WhatsApp chat', mb: 16 },
    { id: 'facebook-gif', name: 'Facebook', mb: 8 },
    { id: 'discord', name: 'Discord', mb: 20 },
    { id: 'small', name: 'Small file', mb: 1 },
  ];
  const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 4].map((n) => ({ id: String(n), name: `${n}×` }));
  const KINDS = [{ id: 'video', name: 'Video' }, { id: 'gif', name: 'GIF' }];
  const FITS = [{ id: 'blur', name: 'Blurred picture' }, { id: 'bars', name: 'Black bars' }];
  const SHAPES = [{ id: 'free', name: 'Free' }, { id: '9:16', name: '9:16' }, { id: '4:5', name: '4:5' }, { id: '1:1', name: '1:1' }, { id: '16:9', name: '16:9' }];
  const STYLES = [{ id: 'outline', name: 'Outline' }, { id: 'box', name: 'Box' }, { id: 'plain', name: 'Plain' }];
  const COLORS = [['White', '#ffffff'], ['Black', '#000000'], ['Yellow', '#ffe600'], ['Pink', '#ff4f93'], ['Blue', '#2f6bff'], ['Green', '#2fd46b']];
  const LOOKS = [{ id: 'brightness', name: 'Brightness' }, { id: 'contrast', name: 'Contrast' }, { id: 'color', name: 'Color' }, { id: 'warmth', name: 'Warmth' }];
  const PACES = [{ id: 'fast', name: 'Speed it up' }, { id: 'keep', name: 'Show fewer frames' }];
  const MAX_BYTES = 250e6; // each finished file is held in memory, and phones have little
  const MAX_TOTAL = 700e6;

  const chosen = { video: VIDEO[0], gif: GIF[0] };
  let kind = 'video';
  let fit = 'blur';
  let shape = 'free';
  let pace = 'fast';
  let crop = null; // in pixels of the original picture; null means all of it
  let speed = 1;
  let look = {}; // brightness, contrast, color, warmth: -100 to 100
  let editing = false;
  let from = 0;
  let to = 0;
  let cuts = [];
  let texts = []; // { text, x, y, size, style, color, a, b }: x and y are 0 to 1, a and b seconds
  let picked = null;
  let file = null;
  let job = null;
  let results = null; // finished files: { file, label, seconds }
  let split = false;
  const extras = new Set(); // ids of the other places to make the video for
  let url = '';
  let downloads = null; // only set when the page runs inside Claude, where plain downloads are blocked

  const video = document.createElement('video');
  video.playsInline = true;
  video.preload = 'auto';
  const view = $('view');

  const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
  const clock = (s) => {
    const t = Math.round(s * 10);
    const sec = (t % 600) / 10;
    return `${Math.floor(t / 600)}:${sec < 10 ? '0' : ''}${sec.toFixed(1)}`;
  };
  const words = (s) => (s < 120 ? `${s} seconds` : s % 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${s / 60} minutes`);

  // Recolors whatever is on a canvas. The graphics chip does it where it can; plain code is the spare.
  const SHADER = [
    'attribute vec2 p;varying vec2 v;void main(){v=vec2(p.x,1.-p.y);gl_Position=vec4(p*2.-1.,0,1);}',
    'precision mediump float;varying vec2 v;uniform sampler2D t;uniform vec4 m[3];void main(){vec4 c=vec4(texture2D(t,v).rgb,1.);gl_FragColor=vec4(dot(m[0],c),dot(m[1],c),dot(m[2],c),1.);}',
  ];
  let chip;
  function openChip() {
    const gl = canvas(2, 2).getContext('webgl', { alpha: false, antialias: false });
    if (!gl) return null;
    const program = gl.createProgram();
    SHADER.forEach((code, i) => { const sh = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER); gl.shaderSource(sh, code); gl.compileShader(sh); gl.attachShader(program, sh); });
    gl.bindAttribLocation(program, 0, 'p');
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return { gl, spot: gl.getUniformLocation(program, 'm') };
  }
  function recolor(ctx) {
    if (!LOOKS.some((l) => look[l.id])) return;
    const m = Core.colorMatrix(look);
    const { width: w, height: h } = ctx.canvas;
    if (chip === undefined || chip?.gl.isContextLost()) chip = openChip();
    if (chip) {
      const { gl, spot } = chip;
      if (gl.canvas.width !== w || gl.canvas.height !== h) { gl.canvas.width = w; gl.canvas.height = h; gl.viewport(0, 0, w, h); }
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, ctx.canvas);
      gl.uniform4fv(spot, m.flat());
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (!gl.isContextLost() && !gl.getError()) return void ctx.drawImage(gl.canvas, 0, 0);
      chip = null;
    }
    const pixels = ctx.getImageData(0, 0, w, h);
    const d = pixels.data;
    for (let i = 0; i < d.length; i += 4) {
      const [r, g, b] = [d[i], d[i + 1], d[i + 2]];
      for (let c = 0; c < 3; c++) d[i + c] = m[c][0] * r + m[c][1] * g + m[c][2] * b + m[c][3] * 255;
    }
    ctx.putImageData(pixels, 0, 0);
  }

  // One function draws both the preview and the finished video, so they always match.
  // draw(ctx, x, y, w, h) paints the whole source frame into that box.
  function makeFrame(W, H) {
    const small = canvas(Math.max(2, Math.round(W / 54)), Math.max(2, Math.round(H / 54)));
    const mid = canvas(Math.round(W / 9), Math.round(H / 9));
    const sc = small.getContext('2d');
    const mc = mid.getContext('2d');
    for (const c of [sc, mc]) { c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; }
    const cover = (c, w, h, sw, sh, draw) => {
      const k = Math.max(w / sw, h / sh);
      draw(c, (w - sw * k) / 2, (h - sh * k) / 2, sw * k, sh * k);
    };
    return (ctx, sw, sh, draw, mode) => {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, W, H);
      const k = Math.min(W / sw, H / sh);
      const w = Math.round(sw * k);
      const h = Math.round(sh * k);
      if (mode === 'blur' && (W - w > 1 || H - h > 1)) {
        // Shrinking then enlarging is a blur that works in every browser and is quick on phones.
        cover(mc, mid.width, mid.height, sw, sh, draw);
        sc.drawImage(mid, 0, 0, small.width, small.height);
        mc.drawImage(small, 0, 0, mid.width, mid.height);
        ctx.drawImage(mid, 0, 0, W, H);
        ctx.fillStyle = '#0003';
        ctx.fillRect(0, 0, W, H);
      }
      const x = Math.round((W - w) / 2);
      const y = Math.round((H - h) / 2);
      draw(ctx, x, y, w, h);
      recolor(ctx);
      if (mode === 'bars') {
        ctx.fillStyle = '#000'; // the bars stay black whatever the brightness
        for (const r of [[0, 0, W, y], [0, y + h, W, H - y - h], [0, 0, x, H], [x + w, 0, W - x - w, H]]) ctx.fillRect(...r);
      }
    };
  }

  const sample = canvas(1280, 720);
  {
    const c = sample.getContext('2d');
    const shape = (color, points) => { c.fillStyle = color; c.beginPath(); for (const [x, y] of points) c.lineTo(x, y); c.fill(); };
    const disc = (color, x, y, r) => { c.fillStyle = color; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
    const sky = c.createLinearGradient(0, 0, 0, 480);
    sky.addColorStop(0, '#1f8fd0'); sky.addColorStop(1, '#ffd9a0');
    c.fillStyle = sky; c.fillRect(0, 0, 1280, 720);
    disc('#fff3c9', 930, 250, 78);
    shape('#6b8fb5', [[0, 400], [210, 250], [390, 370], [560, 280], [800, 420], [1050, 310], [1280, 400], [1280, 480], [0, 480]]);
    c.fillStyle = '#137a94'; c.fillRect(0, 440, 1280, 130);
    c.fillStyle = '#ffe9b8'; for (let i = 0; i < 6; i++) c.fillRect(930 - 70 + i * 9, 452 + i * 17, 140 - i * 18, 5);
    shape('#f0c98a', [[0, 560], [420, 530], [900, 570], [1280, 540], [1280, 720], [0, 720]]);
    c.lineWidth = 9; c.strokeStyle = '#23060f'; c.lineCap = c.lineJoin = 'round';
    for (const x of [545, 745]) { c.beginPath(); c.arc(x, 560, 66, 0, 7); c.stroke(); }
    c.strokeStyle = '#e02463'; c.lineWidth = 12; c.beginPath();
    for (const [x, y] of [[545, 560], [600, 465], [705, 465], [640, 562], [545, 560]]) c.lineTo(x, y);
    c.moveTo(600, 465); c.lineTo(640, 562); c.moveTo(745, 560); c.lineTo(700, 440); c.lineTo(728, 428); c.stroke();
    c.strokeStyle = '#1737d1'; c.lineWidth = 32; c.beginPath(); c.moveTo(600, 440); c.lineTo(655, 490); c.lineTo(640, 555); c.stroke();
    c.strokeStyle = '#fff'; c.lineWidth = 46; c.beginPath(); c.moveTo(600, 430); c.lineTo(645, 330); c.stroke();
    c.strokeStyle = '#7a4527'; c.lineWidth = 18; c.beginPath(); c.moveTo(648, 335); c.lineTo(690, 390); c.lineTo(722, 425); c.stroke();
    disc('#7a4527', 668, 272, 34);
    c.fillStyle = '#e02463'; c.beginPath(); c.arc(666, 264, 38, Math.PI, 0); c.fill();
  }

  const picture = () => (file && video.videoWidth ? { el: video, W: video.videoWidth, H: video.videoHeight } : { el: sample, W: 1280, H: 720 });
  const area = () => { const { W, H } = picture(); return crop || { x: 0, y: 0, w: W, h: H }; };
  const even = (n) => Math.max(2, Math.round(n / 2) * 2);
  const parts = () => Core.keptParts(from, to, cuts);

  function outSize(t = chosen[kind]) {
    if (kind === 'video' && t.w) return { w: t.w, h: t.h };
    const a = area();
    const k = Math.min(1920 / Math.max(a.w, a.h), Math.max(1, 480 / Math.max(a.w, a.h)));
    return { w: even(a.w * k), h: even(a.h * k) };
  }

  const seconds = () => Core.total(parts()) / speed;
  const targets = () => [chosen.video, ...VIDEO.filter((t) => extras.has(t.id) && t !== chosen.video)];
  const tooLong = () => targets().filter((t) => t.max && seconds() > t.max + 0.05);
  const list = (names) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]);

  // What to make: one entry per different file. Places wanting the same thing share it.
  function plans() {
    const groups = new Map();
    const long = tooLong();
    for (const t of targets()) {
      const { w, h } = outSize(t);
      const limit = split && long.includes(t) ? t.max : 0;
      const key = [w, h, limit].join();
      if (!groups.has(key)) groups.set(key, { w, h, places: [], pieces: limit ? Core.splitParts(parts(), (limit - 0.2) * speed) : [parts()] });
      groups.get(key).places.push(t);
    }
    return [...groups.values()];
  }

  const length = () => +$('ends').dataset.max;
  let frame, frameSize;
  function draw() {
    const { el, W, H } = picture();
    if (el === video && video.readyState < 2) return;
    const a = editing ? { x: 0, y: 0, w: W, h: H } : area();
    frame(view.getContext('2d'), a.w, a.h, (c, x, y, w, h) => c.drawImage(el, a.x, a.y, a.w, a.h, x, y, w, h), fit);
    if (!editing) Words.draw(view.getContext('2d'), texts, video.currentTime, length(), $('wording').open ? picked : null);
  }

  function drawBox() {
    $('box').hidden = !editing;
    if (!editing) return;
    const { W, H } = picture();
    const pc = (n, of) => `${(n / of) * 100}%`;
    Object.assign($('box').style, { left: pc(crop.x, W), top: pc(crop.y, H), width: pc(crop.w, W), height: pc(crop.h, H) });
    for (const h of $('box').children) h.hidden = shape !== 'free' && h.dataset.h.length === 1;
  }

  function update() {
    const { W, H } = picture();
    const out = outSize();
    const k = editing ? Math.min(1, 960 / Math.max(W, H)) : Math.min(1, 960 / Math.max(out.w, out.h));
    const size = editing ? [even(W * k), even(H * k)] : [even(out.w * k), even(out.h * k)];
    if (frameSize !== size.join()) {
      frameSize = size.join();
      [view.width, view.height] = size;
      frame = makeFrame(...size);
    }
    const gif = kind === 'gif';
    const t = chosen[kind];
    const press = (id, on) => { for (const b of $(id).children) b.setAttribute('aria-pressed', b.dataset.id === on); };
    press('kinds', kind); press('fits', fit); press('shapes', shape); press('paces', pace); press('speeds', String(speed));
    if ($('target').dataset.kind !== kind) {
      $('target').dataset.kind = kind;
      $('target').replaceChildren(...(gif ? GIF : VIDEO).map((o) => new Option(gif ? `${o.name}, up to ${o.mb} MB` : o.name, o.id)));
    }
    $('target').value = t.id;
    const open = !!file && !!$('ends').dataset.max && !job;
    const len = seconds();
    const a = area();
    const name = (list, id) => list.find((o) => o.id === id).name;
    $('spec').textContent = gif ? "TikTok, Instagram, YouTube and WhatsApp Status don't take GIFs. Use Video for those."
      : `${out.w} × ${out.h}${t.w ? '' : ', the shape of your video or crop'}${t.max ? `, up to ${words(t.max)}` : ''}`;
    $('cutnow').textContent = `${clock(len)}${cuts.length ? `, ${cuts.length} cut${cuts.length > 1 ? 's' : ''}` : ''}`;
    $('cropnow').textContent = !crop ? 'Off' : shape === 'free' ? 'On' : shape;
    $('speednow').textContent = speed === 1 ? 'Normal' : `${speed}×`;
    $('textnow').textContent = texts.length || 'None';
    [...$('texts').children].forEach((b, i) => { b.textContent = texts[i].text.trim() || 'Empty'; b.setAttribute('aria-pressed', texts[i] === picked); });
    $('looknow').textContent = LOOKS.some((l) => look[l.id]) ? 'On' : 'Off';
    for (const l of LOOKS) { const v = look[l.id] || 0; $(l.id).value = v; $(`${l.id}text`).textContent = v > 0 ? `+${v}` : v; }
    $('fitnow').textContent = name(FITS, fit);
    $('pacenow').textContent = name(PACES, pace);
    $('tools').hidden = !open;
    $('fitting').hidden = gif || targets().every((x) => { const o = outSize(x); return Math.abs(a.w / a.h - o.w / o.h) < 0.01; });
    $('also').hidden = gif;
    [...$('extras').children].forEach((b) => { b.hidden = b.dataset.id === t.id; b.setAttribute('aria-pressed', extras.has(b.dataset.id)); });
    $('alsonow').textContent = targets().length > 1 ? `${targets().length - 1} more` : 'None';
    $('pace').hidden = !gif || !open || !gifPlan(0.3).long;
    const long = open && !gif ? tooLong() : [];
    const empty = open && len < 0.1;
    const shortest = Math.min(...long.map((x) => x.max));
    $('warn').hidden = !long.length && !empty;
    $('over').textContent = empty ? 'Nothing is left. Make a cut shorter.'
      : split ? `${plans().filter((g) => g.pieces.length > 1).map((g) => `${list(g.places.map((x) => x.name))}: ${g.pieces.length} parts`).join('. ')}.`
        : `It's ${clock(len)} long. ${list(long.map((x) => `${x.name} (${words(x.max)})`))} may cut it.`;
    $('split').hidden = $('shorten').hidden = !long.length;
    $('split').textContent = split ? "Don't split" : 'Split into parts';
    $('shorten').textContent = `Shorten to ${words(shortest)}`;
    const count = open && !gif && !empty ? plans().reduce((n, g) => n + g.pieces.length, 0) : 1;
    $('make').textContent = gif ? 'Make GIF' : count > 1 ? `Make ${count} videos` : 'Make video';
    $('make').hidden = !open || !!results;
    $('make').disabled = empty;
    drawStrip();
    for (const r of document.querySelectorAll('.cut')) r.refresh();
    drawBox();
    draw();
  }

  const gifPlan = (cost, fps) => {
    const { mb, frames } = chosen.gif;
    const a = area();
    return Core.planGif({ seconds: Core.total(parts()) / speed, W: Math.round(a.w), H: Math.round(a.h), fps, bytes: mb * 1e6 * 0.98, cost, keepSpeed: pace === 'keep', maxFrames: frames });
  };

  function drawStrip() {
    const d = video.duration || 1;
    $('strip').replaceChildren(...parts().map(([s, e]) => {
      const b = document.createElement('b');
      b.style.left = `${(s / d) * 100}%`;
      b.style.width = `${((e - s) / d) * 100}%`;
      return b;
    }), playhead);
    movePlayhead();
  }
  const playhead = document.createElement('u');
  const movePlayhead = () => { playhead.style.left = `${(video.currentTime / (video.duration || 1)) * 100}%`; };

  // One line with a slider and one-second buttons. get and set work in seconds.
  function row(id, label, get, set, peek = get) {
    const el = document.createElement('div');
    el.className = 'cut';
    const name = Object.assign(document.createElement('label'), { htmlFor: id, textContent: label });
    const range = Object.assign(document.createElement('input'), { type: 'range', id, min: 0, step: 0.1, max: $('ends').dataset.max });
    const text = document.createElement('output');
    const put = (v) => { set(Math.min(Math.max(0, v), +range.max)); video.pause(); video.currentTime = Math.max(0.001, peek()); changed(); };
    const step = (sign, by) => {
      const b = Object.assign(document.createElement('button'), { type: 'button', textContent: sign, onclick: () => put(get() + by) });
      b.setAttribute('aria-label', `${label} one second ${by < 0 ? 'earlier' : 'later'}`);
      return b;
    };
    range.oninput = () => put(+range.value);
    el.append(name, step('−', -1), range, step('+', 1), text);
    el.refresh = () => { range.value = get(); text.textContent = clock(get()); };
    return el;
  }

  function buildRows() {
    const GAP = 0.3;
    const max = +$('ends').dataset.max;
    $('ends').replaceChildren(
      row('from', 'Start', () => from, (v) => { from = Math.max(0, Math.min(v, to - GAP)); }),
      row('to', 'End', () => to, (v) => { to = Math.min(max, Math.max(v, from + GAP)); }));
    $('cuts').replaceChildren(...cuts.map((c, i) => {
      const el = document.createElement('div');
      el.className = 'part';
      el.append(`Cut ${i + 1}`,
        row(`cut${i}a`, 'From', () => c.a, (v) => { c.a = Math.max(0, Math.min(v, c.b - 0.1)); }),
        row(`cut${i}b`, 'To', () => c.b, (v) => { c.b = Math.min(max, Math.max(v, c.a + 0.1)); }),
        Object.assign(document.createElement('button'), { type: 'button', textContent: 'Put this part back', onclick: () => { cuts.splice(i, 1); buildRows(); changed(); } }));
      return el;
    }));
  }

  function buildTexts() {
    $('texts').replaceChildren(...(texts.length > 1 ? texts : []).map((t) => Object.assign(document.createElement('button'), { type: 'button', onclick: () => pick(t) })));
    $('editor').replaceChildren();
    const t = picked;
    if (!t) return;
    const make = (tag, props, ...inside) => { const el = Object.assign(document.createElement(tag), props); el.append(...inside); return el; };
    const choices = (label, className, list) => {
      const el = make('div', { className });
      el.setAttribute('role', 'group');
      el.setAttribute('aria-label', label);
      const show = () => list.forEach((o, i) => el.children[i].setAttribute('aria-pressed', o.on()));
      el.append(...list.map((o) => { const b = make('button', { type: 'button', textContent: o.text || '', onclick: () => { o.set(); show(); changed(); } }); if (!o.text) { b.style.background = o.fill; b.setAttribute('aria-label', o.name); } return b; }));
      show();
      return el;
    };
    const box = make('textarea', { id: 'words', rows: 2, maxLength: 300, value: t.text, oninput: () => { t.text = box.value; changed(); }, onfocus: () => { if (t.text === 'Your text') box.select(); } });
    box.setAttribute('aria-label', 'Your words');
    const size = make('input', { type: 'range', id: 'textsize', min: 3, max: 18, step: 0.5, value: t.size, oninput: () => { t.size = +size.value; changed(); } });
    $('editor').append(
      box,
      choices('Text style', 'chips', STYLES.map((o) => ({ text: o.name, on: () => t.style === o.id, set: () => { t.style = o.id; } }))),
      choices('Text color', 'chips dots', COLORS.map(([name, fill]) => ({ name, fill, on: () => t.color === fill, set: () => { t.color = fill; } }))),
      make('div', { className: 'look' }, make('label', { htmlFor: 'textsize', textContent: 'Size' }), size),
      make('div', {},
        row('texta', 'From', () => t.a, (v) => { t.a = Math.max(0, Math.min(v, t.b - 0.2)); }),
        row('textb', 'Until', () => t.b, (v) => { t.b = Math.min(length(), Math.max(v, t.a + 0.2)); }, () => t.b - 0.1)),
      make('div', { className: 'chips' },
        make('button', { type: 'button', textContent: 'Show all the time', onclick: () => { t.a = 0; t.b = length(); changed(); } }),
        make('button', { type: 'button', textContent: 'Remove', onclick: () => { texts = texts.filter((x) => x !== t); pick(texts.at(-1) || null); } })));
  }
  function pick(t) {
    picked = t;
    if (t && !Words.showing(t, video.currentTime, length())) { video.pause(); video.currentTime = Math.max(0.001, t.a + 0.02); }
    buildTexts();
    changed();
  }
  $('addtext').onclick = () => {
    // At the start of the video, words stay up throughout. Further in, they act as a caption.
    const now = video.currentTime;
    const whole = now < Math.max(0.2, from + 0.2);
    // Look like the last one of the same sort, and stay clear of words already on screen.
    const timed = (x) => x.a > 0 || x.b < length();
    const last = texts.findLast((x) => timed(x) !== whole) || texts.at(-1);
    const busy = (y) => texts.some((x) => (whole || !timed(x)) && Math.abs(x.y - y) < 0.15);
    const y = [last && !whole ? last.y : 0.75, 0.75, 0.2, 0.5].find((v) => !busy(v)) ?? 0.35;
    const t = { text: 'Your text', x: 0.5, y, size: last ? last.size : 8, style: last ? last.style : 'outline', color: last ? last.color : '#ffffff', a: whole ? 0 : Math.min(now, length() - 0.2), b: whole ? length() : Math.min(length(), now + 3) };
    texts.push(t);
    video.pause();
    pick(t);
  };
  $('wording').ontoggle = () => { document.querySelector('.frame').classList.toggle('placing', $('wording').open); draw(); };
  view.onpointerdown = (e) => {
    if (!$('wording').open || job || !texts.length) return;
    const r = view.getBoundingClientRect();
    const at = (m) => [(m.clientX - r.left) / r.width, (m.clientY - r.top) / r.height];
    const [x, y] = at(e);
    const t = Words.hit(texts, x * view.width, y * view.height, view.width, view.height, video.currentTime, length());
    if (!t) return;
    e.preventDefault();
    view.setPointerCapture(e.pointerId);
    if (t !== picked) pick(t);
    const [dx, dy] = [t.x - x, t.y - y];
    let moved = false;
    view.onpointermove = (m) => {
      const [mx, my] = at(m);
      t.x = Math.min(1, Math.max(0, mx + dx));
      t.y = Math.min(1, Math.max(0, my + dy));
      if (Math.abs(t.x - 0.5) < 0.02) t.x = 0.5; // settle in the middle
      if (!moved) { moved = true; changed(); } else draw();
    };
    view.onpointerup = view.onpointercancel = () => { view.onpointermove = null; };
  };

  $('addcut').onclick = () => {
    // Start from where the video is paused, if that is somewhere in the middle.
    const list = parts();
    const now = video.currentTime;
    const [s, e] = list.find(([x, y]) => now > x + 0.2 && now < y - 0.2) || list.reduce((m, p) => (p[1] - p[0] > m[1] - m[0] ? p : m), list[0] || [from, to]);
    const inside = now > s + 0.2 && now < e - 0.2;
    const len = (e - s) / 4;
    const a = inside ? now : s + (e - s) * 0.375;
    cuts.push({ a, b: Math.min(a + len, e) });
    buildRows();
    video.pause();
    video.currentTime = a;
    changed();
  };
  $('strip').onpointerdown = (e) => {
    const r = $('strip').getBoundingClientRect();
    video.currentTime = Math.min(Math.max(0.001, ((e.clientX - r.left) / r.width) * video.duration), video.duration - 0.05);
  };

  const ratio = () => { if (shape === 'free') return null; const [a, b] = shape.split(':'); return a / b; };
  for (const h of ['n', 's', 'e', 'w', 'nw', 'ne', 'sw', 'se']) {
    const i = document.createElement('i');
    i.dataset.h = h;
    $('box').append(i);
  }
  const moveBox = (start, handle, dx, dy) => {
    const { W, H } = picture();
    const small = (48 * W) / view.clientWidth; // never smaller than a fingertip can grab
    crop = Core.dragBox(start, handle, dx, dy, W, H, ratio(), small);
    results = null;
    drawBox();
  };
  $('box').onpointerdown = (e) => {
    e.preventDefault();
    $('box').focus();
    $('box').setPointerCapture(e.pointerId);
    const handle = e.target.dataset.h || 'move';
    const start = crop;
    const k = picture().W / view.clientWidth;
    $('box').onpointermove = (m) => moveBox(start, handle, (m.clientX - e.clientX) * k, (m.clientY - e.clientY) * k);
    $('box').onpointerup = $('box').onpointercancel = () => { $('box').onpointermove = null; };
  };
  $('box').onkeydown = (e) => {
    const [dx, dy] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key] || [];
    if (dx === undefined) return;
    e.preventDefault();
    const k = picture().W / 100;
    moveBox(crop, e.shiftKey ? 'se' : 'move', dx * k, dy * k);
  };
  // The crop box shows while its section is open.
  $('crop').ontoggle = () => {
    if ($('crop').open === editing || job || !file) return;
    editing = $('crop').open;
    if (editing && !crop) { const { W, H } = picture(); crop = shape === 'free' ? { x: W * 0.1, y: H * 0.1, w: W * 0.8, h: H * 0.8 } : Core.fitBox(W, H, ratio()); }
    changed();
    if (editing) view.scrollIntoView({ block: 'nearest' });
  };
  $('cropped').onclick = () => { $('crop').open = false; };
  $('uncrop').onclick = () => { editing = false; crop = null; shape = 'free'; $('crop').open = false; changed(); };

  // Any change makes the finished file out of date.
  function changed() {
    results = null;
    $('done').hidden = true;
    $('gif').hidden = true;
    $('status').textContent = '';
    update();
  }

  function reset() {
    crop = null;
    editing = false;
    cuts = [];
    split = false;
    texts = [];
    picked = null;
    buildTexts();
    from = to = 0;
    speed = 1;
    look = {};
    shape = 'free';
    delete $('ends').dataset.max;
    for (const d of document.querySelectorAll('details')) d.open = false;
  }

  function fail(message) {
    file = null;
    reset();
    video.pause();
    video.removeAttribute('src');
    $('play').hidden = true;
    $('note').hidden = false;
    $('picktext').textContent = 'Choose a video';
    $('picktext').parentElement.classList.remove('has');
    changed();
    $('status').textContent = message;
  }

  $('file').onchange = () => {
    const f = $('file').files[0];
    $('file').value = '';
    if (!f) return;
    if (url) URL.revokeObjectURL(url);
    url = URL.createObjectURL(f);
    file = f;
    video.pause();
    $('play').textContent = 'Play'; // loading drops the pause event
    video.src = url;
    video.load();
    $('picktext').textContent = `${f.name.length > 28 ? f.name.slice(0, 25) + '…' : f.name} (change)`;
    $('picktext').parentElement.classList.add('has');
    $('note').hidden = true;
    reset();
    changed();
    $('status').textContent = 'Opening your video…';
  };

  video.onerror = () => { if (file) fail("This browser can't open that video. Try Chrome, or save the video as MP4 first."); };
  video.onloadedmetadata = () => {
    if (!video.videoWidth) return fail('That file has no picture in it. Choose a video.');
    // Screen recorders and browsers can leave the length out; seeking far ahead finds it.
    if (!Number.isFinite(video.duration)) { video.ondurationchange = () => { if (Number.isFinite(video.duration)) { video.ondurationchange = null; ready(); } }; video.currentTime = 1e7; return; }
    ready();
  };
  function ready() {
    const d = Math.max(0.1, Math.floor(video.duration * 10) / 10);
    $('ends').dataset.max = d;
    from = 0;
    to = d;
    buildRows();
    $('play').hidden = false;
    video.currentTime = 0.001; // Android shows no first frame until something seeks
    changed();
  }
  video.onseeked = video.onloadeddata = () => { draw(); movePlayhead(); };
  // While playing, jump over whatever has been cut.
  function follow() {
    const list = parts();
    if (!list.length) return video.pause();
    const now = video.currentTime;
    if (video.seeking || list.some(([s, e]) => now >= s - 0.05 && now < e)) return;
    video.currentTime = (list.find(([s]) => s > now) || list[0])[0];
  }
  const tick = () => {
    follow();
    if (!video.seeking && parts().some(([s, e]) => video.currentTime >= s - 0.01 && video.currentTime < e)) draw();
    movePlayhead();
    if (!video.paused) requestAnimationFrame(tick);
  };
  video.onplay = () => { video.playbackRate = speed; $('play').textContent = 'Pause'; tick(); };
  video.onpause = () => { $('play').textContent = 'Play'; };
  video.onended = () => { video.currentTime = parts()[0]?.[0] ?? 0; video.play().catch(() => {}); };
  $('play').onclick = () => {
    if (!video.paused) return video.pause();
    follow();
    video.play().catch(() => {});
  };

  $('split').onclick = () => { split = !split; changed(); };
  $('shorten').onclick = () => {
    // End where the kept parts add up to the shortest limit.
    split = false;
    to = Core.sourceTime(parts(), Math.min(...tooLong().map((t) => t.max)) * speed);
    video.currentTime = Math.max(0.001, to - 0.05);
    changed();
  };

  const chips = (id, list, pick) => $(id).append(...list.map((o) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.id = o.id;
    b.textContent = o.name;
    b.onclick = () => { pick(o); changed(); };
    return b;
  }));
  chips('kinds', KINDS, (o) => { kind = o.id; });
  $('target').onchange = () => { chosen[kind] = (kind === 'gif' ? GIF : VIDEO).find((o) => o.id === $('target').value); changed(); };
  $('looks').append(...LOOKS.map(({ id, name }) => {
    const el = document.createElement('div');
    el.className = 'look';
    el.append(
      Object.assign(document.createElement('label'), { htmlFor: id, textContent: name }),
      Object.assign(document.createElement('input'), { type: 'range', id, min: -100, max: 100, step: 1, value: 0, oninput: (e) => { look[id] = +e.target.value; changed(); } }),
      Object.assign(document.createElement('output'), { id: `${id}text` }));
    return el;
  }));
  $('unlook').onclick = () => { look = {}; changed(); };
  chips('speeds', SPEEDS, (o) => { speed = +o.id; video.playbackRate = speed; });
  chips('extras', VIDEO, (o) => { if (!extras.delete(o.id)) extras.add(o.id); });
  chips('fits', FITS, (o) => { fit = o.id; });
  chips('paces', PACES, (o) => { pace = o.id; });
  chips('shapes', SHAPES, (o) => { shape = o.id; const { W, H } = picture(); crop = Core.fitBox(W, H, ratio(), crop); });

  const loadScript = (src) => new Promise((ok, no) => document.head.append(Object.assign(document.createElement('script'), { src, onload: ok, onerror: () => no(new Error('load')) })));
  const SAY = {
    old: "This browser can't make videos. Open this page in an up-to-date Chrome on Android or on a computer.",
    read: "This browser can't read that video's format. Try another video, or save it as MP4 first.",
    size: "Even the smallest GIF of this is over the limit. Trim it shorter, or pick a platform with more room.",
    load: 'Part of the page did not load. Check your connection and try again.',
  };

  // Copies part of a sound, with a 5 ms fade wherever a cut would click.
  function slice(s, { off, len, first, last }) {
    const rate = s.sampleRate;
    const skip = Math.min(s.numberOfFrames - 1, Math.round(off * rate));
    const n = Math.min(s.numberOfFrames - skip, Math.max(1, Math.round(len * rate)));
    const ch = s.numberOfChannels;
    const ramp = Math.min(n, Math.round(rate * 0.005));
    return Array.from({ length: ch }, (_, c) => {
      const plane = new Float32Array(n);
      s.copyTo(plane, { planeIndex: c, format: 'f32-planar', frameOffset: skip, frameCount: n });
      if (first) for (let i = 0; i < ramp; i++) plane[i] *= i / ramp;
      if (last) for (let i = 0; i < ramp; i++) plane[n - 1 - i] *= i / ramp;
      return plane;
    });
  }

  // Sound for a video with cuts or a changed speed.
  function soundEditor(M, joined) {
    let stretch, start;
    let made = 0;
    const whole = Core.total(joined);
    return (s) => {
      const rate = s.sampleRate;
      const out = [];
      const give = (planes, at) => {
        const n = planes[0].length;
        if (!n) return;
        const data = new Float32Array(n * planes.length);
        planes.forEach((p, c) => data.set(p, c * n));
        out.push(new M.AudioSample({ data, format: 'f32-planar', numberOfChannels: planes.length, sampleRate: rate, timestamp: at }));
      };
      for (const p of Core.place(joined, s.timestamp, s.duration)) {
        const planes = slice(s, p);
        if (speed === 1) { give(planes, p.at); continue; }
        stretch ??= Core.stretcher(planes.length, rate, speed);
        start ??= p.at / speed;
        for (const more of [stretch.push(planes), ...(p.last && p.at + p.len > whole - 1e-4 ? [stretch.flush()] : [])]) {
          give(more, start + made / rate);
          made += more[0].length;
        }
      }
      return out.length ? out : null;
    };
  }

  const progress = (what, p) => { $('bar').value = p; $('status').textContent = `${what}, ${Math.round(p * 100)}%. Keep this page open.`; };

  async function makeVideo({ w, h, keep, most, onProgress }) {
    const mode = fit;
    const a = area();
    const start = keep[0][0];
    const end = keep.at(-1)[1];
    const joined = keep.map(([s, e]) => [s - start, e - start]);
    const edited = keep.length > 1 || speed !== 1;
    if (!globalThis.VideoEncoder) throw new Error('old');
    if (!globalThis.Mediabunny) await loadScript('vendor/mediabunny.js');
    const M = Mediabunny;
    const input = new M.Input({ source: new M.BlobSource(file), formats: M.ALL_FORMATS });
    try {
      const track = await input.getPrimaryVideoTrack();
      if (!track || !(await track.canDecode())) throw new Error('read');
      const bitrate = Math.round(Math.min(w * h * 3.8, (most * 8 * speed) / Core.total(keep)));
      const quality = new M.Quality({ bitrate });
      if (!(await M.canEncodeVideo('avc', { width: w, height: h, quality }))) throw new Error('old');
      const audio = await input.getPrimaryAudioTrack();
      if (audio && !(await M.canEncodeAudio('aac'))) {
        if (!globalThis.MediabunnyAacEncoder) await loadScript('vendor/aac-encoder.js');
        MediabunnyAacEncoder.registerAacEncoder();
      }
      const { averagePacketRate: rate } = await track.computePacketStats(120);
      const out = canvas(w, h);
      const ctx = out.getContext('2d', { alpha: false });
      const paint = makeFrame(w, h);
      let slot = -1;
      const output = new M.Output({ format: new M.Mp4OutputFormat({ fastStart: 'in-memory' }), target: new M.BufferTarget() });
      const conversion = await M.Conversion.init({
        input, output, tracks: 'primary', trim: { start, end }, showWarnings: false,
        video: {
          codec: 'avc', quality, forceTranscode: true, allowTransformationMetadata: false, keyFrameInterval: 2,
          ...(rate > 31 && speed === 1 ? { frameRate: 30 } : {}),
          processedWidth: w, processedHeight: h,
          process: (s) => {
            const paintAt = (t) => {
              paint(ctx, a.w, a.h, (c, x, y, dw, dh) => s.draw(c, a.x, a.y, a.w, a.h, x, y, dw, dh), mode);
              Words.draw(ctx, texts, t + start, length());
            };
            const t = s.timestamp;
            const d = s.duration || 1e-3;
            // A still moment can be one long frame. Break it where words come or go.
            const changes = d > 0.1 ? texts.flatMap((x) => [x.a - start, x.b - start]).filter((x) => x > t && x < t + d).sort((x, y) => x - y) : [];
            if (!edited && !changes.length) { paintAt(t); return out; }
            const made = [];
            [t, ...changes].forEach((u, i) => {
              const len = (changes[i] ?? t + d) - u;
              let places = Core.place(joined, u, len).map((p) => ({ at: p.at / speed, len: p.len / speed }));
              // Sped-up video has more frames a second than anyone can see. Keep 30.
              if (rate * speed > 31) places = places.filter((p) => { const n = Math.floor(p.at * 30 + 0.01); const keepIt = n > slot; if (keepIt) slot = n; return keepIt; });
              if (!places.length) return;
              paintAt(u);
              made.push(...places.map((p) => new M.VideoSample(out, { timestamp: p.at, duration: p.len })));
            });
            return made.length ? made : null;
          },
        },
        audio: { codec: 'aac', ...(edited ? { process: soundEditor(M, joined) } : {}) },
      });
      if (!conversion.isValid) throw new Error('read');
      const lostSound = !!audio && conversion.discardedTracks.some((t) => t.track.type === 'audio');
      if (job.stop) throw new Error('stop');
      job.conversion = conversion;
      conversion.onProgress = onProgress;
      await conversion.execute();
      return { buffer: output.target.buffer, lostSound };
    } finally {
      input.dispose?.();
    }
  }

  // Makes every file the plans ask for, one after another.
  async function makeVideos(mine) {
    const todo = plans().flatMap(({ w, h, places, pieces }) => pieces.map((keep, i) => ({
      w, h, keep,
      name: `clipfit-${places.map((t) => t.id).join('-')}${pieces.length > 1 ? `-part-${i + 1}-of-${pieces.length}` : ''}.mp4`,
      label: `${list(places.map((t) => t.name))}${pieces.length > 1 ? `, part ${i + 1} of ${pieces.length}` : ''}`,
    })));
    const whole = todo.reduce((n, x) => n + Core.total(x.keep), 0);
    const made = [];
    let before = 0;
    let note = '';
    for (const [i, x] of todo.entries()) {
      const share = Core.total(x.keep) / whole;
      const what = todo.length > 1 ? `Making video ${i + 1} of ${todo.length}` : 'Making your video';
      try {
        const { buffer, lostSound } = await makeVideo({ ...x, most: Math.min(MAX_BYTES, MAX_TOTAL * share), onProgress: (p) => progress(what, before + p * share) });
        made.push({ file: new File([buffer], x.name, { type: 'video/mp4' }), label: x.label, seconds: Core.total(x.keep) / speed });
        if (lostSound) note = " The sound couldn't be kept.";
      } catch (e) {
        if (mine.stop || !made.length) throw e;
        console.error(e);
        note += ` The other ${todo.length - made.length} couldn't be made.`; // keep what did work
        break;
      }
      if (mine.stop) throw new Error('stop');
      before += share;
    }
    return { files: made, note, together: plans().length === 1 };
  }

  // Talks to gif-worker.js. Two frames may wait there, so reading and building overlap.
  function gifBuilder() {
    const worker = new Worker('gif-worker.js', { type: 'module' });
    const waiting = [];
    let failed;
    const settle = (error, value) => { if (error) { failed = error; while (waiting.length) waiting.shift().no(error); } else waiting.shift()?.ok(value); };
    worker.onmessage = ({ data }) => settle(data.error && new Error(data.error), data);
    worker.onerror = () => settle(new Error('load'));
    const ask = (message, move) => {
      if (failed) return Promise.reject(failed);
      const p = new Promise((ok, no) => waiting.push({ ok, no }));
      p.catch(() => {});
      worker.postMessage(message, move);
      return p;
    };
    return {
      start: (settings) => worker.postMessage({ start: settings }),
      add: (data, delay) => ask({ frame: data.buffer, delay }, [data.buffer]),
      finish: () => ask({}),
      close: () => worker.terminate(),
    };
  }

  async function makeGif(mine) {
    const { id, mb } = chosen.gif;
    const a = area();
    const keep = parts();
    const seconds = Core.total(keep);
    const limit = mb * 1e6;
    const aim = limit * 0.98;
    if (!globalThis.VideoDecoder) throw new Error('old');
    if (!globalThis.Mediabunny) await loadScript('vendor/mediabunny.js');
    const M = Mediabunny;
    const input = new M.Input({ source: new M.BlobSource(file), formats: M.ALL_FORMATS });
    const builder = gifBuilder();
    try {
      const track = await input.getPrimaryVideoTrack();
      if (!track || !(await track.canDecode())) throw new Error('read');
      const sink = new M.VideoSampleSink(track);
      const fps = Math.max(1, (await track.computePacketStats(120)).averagePacketRate * Math.min(1, speed));

      // Reads the picture at each time and hands it over; each(reply, i) hears back in order.
      async function build(times, w, h, delay, each) {
        const ctx = canvas(w, h).getContext('2d', { willReadFrequently: true });
        ctx.imageSmoothingQuality = 'high';
        const sent = [];
        let i = 0;
        for await (const s of sink.samplesAtTimestamps(times)) {
          if (mine.stop) { s?.close(); throw new Error('stop'); }
          if (s) { s.draw(ctx, a.x, a.y, a.w, a.h, 0, 0, w, h); s.close(); recolor(ctx); Words.draw(ctx, texts, times[i + sent.length], length()); }
          sent.push(builder.add(ctx.getImageData(0, 0, w, h).data, delay));
          if (sent.length > 2) each(await sent.shift(), i++);
        }
        while (sent.length) each(await sent.shift(), i++);
        if (mine.stop) throw new Error('stop');
      }
      const at = (u) => Core.sourceTime(keep, Math.min(u * speed, seconds - 0.001));
      const stepOf = (p) => (p.delay * p.speed) / 100;

      // Try pairs of frames from across the video, to learn what it costs per pixel at middling
      // quality. The builder then steers quality to land just under the limit.
      const MIDDLE = 0.3;
      let cost = 0.35;
      for (let go = 0; go < 2; go++) {
        const p = gifPlan(cost, fps);
        if (p.frames < 3) break;
        let sum = 0;
        let before = 0;
        for (let i = 0; i < 6; i++) {
          const u = ((i + 0.5) / 6) * (seconds / speed);
          builder.start({ w: p.w, h: p.h, frames: 2, budget: 0, k: MIDDLE });
          await build([at(u), at(u + stepOf(p))], p.w, p.h, 10, ({ size }, n) => { if (n) sum += size - before; else before = size; });
        }
        const found = Math.max(0.004, sum / 6 / (p.w * p.h));
        const close = Math.abs(Math.log(found / cost)) < 0.25;
        cost = found;
        if (close) break;
      }

      let best = null;
      let full = false;
      for (let go = 0; go < 4; go++) {
        const p = gifPlan(cost, fps);
        builder.start({ w: p.w, h: p.h, frames: p.frames, budget: aim, k: MIDDLE });
        let size = 0;
        let quality = 0;
        await build(Array.from({ length: p.frames }, (_, i) => at(i * stepOf(p))), p.w, p.h, p.delay, (r, i) => {
          size = r.size;
          quality += r.k / p.frames;
          progress(go ? 'Improving your GIF' : 'Making your GIF', (i + 1) / p.frames);
        });
        const { bytes } = await builder.finish();
        if (bytes.length <= limit && (!best || bytes.length > best.data.length)) best = { data: bytes, p };
        full = p.q > 0.995 && !p.long;
        const good = bytes.length <= limit && bytes.length > limit * 0.93;
        if ((good && quality < 0.75) || (best && full) || (best && go > 1)) break;
        // What it would have cost at middling quality, going by where the steering ended up.
        cost = Math.max(0.002, (size / (p.frames * p.w * p.h)) * Math.exp(1.6 * (quality - MIDDLE)));
      }
      if (!best) throw new Error('size');
      const { p: q, data } = best;
      const how = [`${q.w} × ${q.h}`, `${(100 / q.delay).toFixed(100 / q.delay < 3 ? 1 : 0)} frames a second`];
      if (q.speed > 1.05) how.push(`sped up ${q.speed.toFixed(1)}× to fit`);
      const small = full && data.length < limit * 0.9 ? " That's this clip's full quality, so it doesn't need the whole limit." : '';
      return { files: [{ file: new File([data], `clipfit-${id}.gif`, { type: 'image/gif' }) }], note: ` ${how.join(', ')}.${small}` };
    } finally {
      builder.close();
      input.dispose?.();
    }
  }

  $('make').onclick = async () => {
    if (!file || job) return;
    video.pause();
    editing = false;
    job = {};
    const mine = job;
    update();
    $('make').hidden = true;
    $('working').hidden = false;
    $('bar').value = 0;
    $('status').textContent = 'Getting ready…';
    for (const d of document.querySelectorAll('details')) d.open = false;
    const locked = document.querySelectorAll('#setup button,#target,#file');
    for (const el of locked) el.disabled = true;
    let lock;
    try { lock = await navigator.wakeLock?.request('screen'); } catch { /* the screen may dim, nothing else changes */ }
    let made, message;
    try {
      made = kind === 'gif' ? await makeGif(mine) : await makeVideos(mine);
    } catch (e) {
      message = mine.stop ? 'Cancelled.' : SAY[e.message] || 'Something went wrong while making it. Try a shorter part of it.';
      if (!mine.stop) console.error(e);
    }
    lock?.release().catch(() => {});
    job = null;
    for (const el of locked) el.disabled = false;
    $('working').hidden = true;
    changed();
    if (!made) { $('status').textContent = message; return; }
    results = made.files;
    const files = results.map((r) => r.file);
    $('make').hidden = true;
    $('done').hidden = false;
    const many = files.length > 1;
    const gif = files[0].type === 'image/gif';
    // Parts of one video belong together. Versions for different apps are shared one by one.
    $('share').hidden = !canShare(files) || (many && !made.together);
    $('share').textContent = many ? 'Share all to an app' : 'Share to an app';
    $('save').textContent = many ? `Save all ${files.length}` : gif ? 'Save GIF' : 'Save video';
    if (gif) {
      if ($('gif').src) URL.revokeObjectURL($('gif').src);
      $('gif').src = URL.createObjectURL(files[0]);
      $('gif').hidden = false;
    }
    $('files').replaceChildren(...(many ? results : []).map(({ file: f, label, seconds: s }) => {
      const li = document.createElement('li');
      const text = document.createElement('div');
      text.append(label, Object.assign(document.createElement('small'), { textContent: `${clock(s)}, ${(f.size / 1e6).toFixed(1)} MB` }));
      li.append(text, ...(canShare([f]) ? [Object.assign(document.createElement('button'), { textContent: 'Share', onclick: () => share([f]) })] : []), Object.assign(document.createElement('button'), { textContent: 'Save', onclick: () => save([f]) }));
      return li;
    }));
    const size = files.reduce((n, f) => n + f.size, 0) / 1e6;
    $('status').textContent = `Ready: ${many ? `${files.length} videos, ` : ''}${size.toFixed(1)} MB.${made.note}`;
  };
  $('cancel').onclick = () => { if (job) { job.stop = true; job.conversion?.cancel().catch(() => {}); } };

  function canShare(files) {
    try { return !globalThis.claude && !!navigator.canShare?.({ files }); } catch { return false; }
  }
  async function share(files) {
    try { await navigator.share({ files }); } catch (e) { if (e.name !== 'AbortError') $('status').textContent = "Your phone couldn't share it. Save it, then post it from your gallery."; }
  }
  async function save(files) {
    if (globalThis.claude) {
      downloads ??= await globalThis.claude.use('downloads');
      if (!downloads) { $('status').textContent = "Saving isn't available in this preview."; return; }
      try { for (const f of files) await downloads.save({ filename: f.name, data: f }); $('status').textContent = 'Saved.'; } catch { $('status').textContent = "It wasn't saved. Press Save to try again."; }
      return;
    }
    for (const f of files) {
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(f), download: f.name });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      if (files.length > 1) await new Promise((r) => setTimeout(r, 500)); // browsers drop downloads that start together
    }
    $('status').textContent = files.length > 1 ? 'Saved to your downloads. If your browser asks to save several files, allow it.' : 'Saved to your downloads.';
  }
  $('share').onclick = () => share(results.map((r) => r.file));
  $('save').onclick = () => save(results.map((r) => r.file));

  update();
}
