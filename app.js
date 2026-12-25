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
  const PACES = [{ id: 'fast', name: 'Speed it up' }, { id: 'keep', name: 'Show fewer frames' }];
  const MAX_BYTES = 250e6; // the finished file is held in memory, and phones have little

  const chosen = { video: VIDEO[0], gif: GIF[0] };
  let kind = 'video';
  let fit = 'blur';
  let shape = 'free';
  let pace = 'fast';
  let crop = null; // in pixels of the original picture; null means all of it
  let speed = 1;
  let editing = false;
  let from = 0;
  let to = 0;
  let cuts = [];
  let file = null;
  let job = null;
  let result = null;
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
      draw(ctx, Math.round((W - w) / 2), Math.round((H - h) / 2), w, h);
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

  function outSize() {
    const t = chosen[kind];
    if (kind === 'video' && t.w) return { w: t.w, h: t.h };
    const a = area();
    const k = Math.min(1920 / Math.max(a.w, a.h), Math.max(1, 480 / Math.max(a.w, a.h)));
    return { w: even(a.w * k), h: even(a.h * k) };
  }

  let frame, frameSize;
  function draw() {
    const { el, W, H } = picture();
    if (el === video && video.readyState < 2) return;
    const a = editing ? { x: 0, y: 0, w: W, h: H } : area();
    frame(view.getContext('2d'), a.w, a.h, (c, x, y, w, h) => c.drawImage(el, a.x, a.y, a.w, a.h, x, y, w, h), fit);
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
    const len = Core.total(parts()) / speed;
    const a = area();
    const name = (list, id) => list.find((o) => o.id === id).name;
    $('spec').textContent = gif ? "TikTok, Instagram, YouTube and WhatsApp Status don't take GIFs. Use Video for those."
      : `${out.w} × ${out.h}${t.w ? '' : ', the shape of your video or crop'}${t.max ? `, up to ${words(t.max)}` : ''}`;
    $('cutnow').textContent = `${clock(len)}${cuts.length ? `, ${cuts.length} cut${cuts.length > 1 ? 's' : ''}` : ''}`;
    $('cropnow').textContent = !crop ? 'Off' : shape === 'free' ? 'On' : shape;
    $('speednow').textContent = speed === 1 ? 'Normal' : `${speed}×`;
    $('fitnow').textContent = name(FITS, fit);
    $('pacenow').textContent = name(PACES, pace);
    $('tools').hidden = !open;
    $('fitting').hidden = gif || Math.abs(a.w / a.h - out.w / out.h) < 0.01;
    $('pace').hidden = !gif || !open || !gifPlan(0.3).long;
    const over = open && !gif && t.max && len > t.max + 0.05;
    const empty = open && len < 0.1;
    $('warn').hidden = !over && !empty;
    $('over').textContent = empty ? 'Nothing is left. Make a cut shorter.' : `It's ${clock(len)} long. ${t.name} may cut it at ${words(t.max)}.`;
    $('shorten').hidden = !over;
    $('shorten').textContent = `Shorten to ${words(t.max)}`;
    $('make').textContent = gif ? 'Make GIF' : 'Make video';
    $('make').hidden = !open || !!result;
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
  function row(id, label, get, set) {
    const el = document.createElement('div');
    el.className = 'cut';
    const name = Object.assign(document.createElement('label'), { htmlFor: id, textContent: label });
    const range = Object.assign(document.createElement('input'), { type: 'range', id, min: 0, step: 0.1, max: $('ends').dataset.max });
    const text = document.createElement('output');
    const put = (v) => { set(Math.min(Math.max(0, v), +range.max)); video.pause(); video.currentTime = Math.max(0.001, get()); changed(); };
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
    result = null;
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
    result = null;
    $('done').hidden = true;
    $('gif').hidden = true;
    $('status').textContent = '';
    update();
  }

  function reset() {
    crop = null;
    editing = false;
    cuts = [];
    from = to = 0;
    speed = 1;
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

  $('shorten').onclick = () => {
    // End where the kept parts add up to the limit.
    to = Core.sourceTime(parts(), chosen.video.max * speed);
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
  chips('speeds', SPEEDS, (o) => { speed = +o.id; video.playbackRate = speed; });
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

  async function makeVideo() {
    const { id } = chosen.video;
    const { w, h } = outSize();
    const mode = fit;
    const a = area();
    const keep = parts();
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
      const bitrate = Math.round(Math.min(w * h * 3.8, (MAX_BYTES * 8 * speed) / Core.total(keep)));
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
            let places = null;
            if (edited) {
              places = Core.place(joined, s.timestamp, s.duration || 1e-3).map((p) => ({ at: p.at / speed, len: p.len / speed }));
              // Sped-up video has more frames a second than anyone can see. Keep 30.
              if (rate * speed > 31) places = places.filter((p) => { const n = Math.floor(p.at * 30 + 0.01); const keepIt = n > slot; if (keepIt) slot = n; return keepIt; });
              if (!places.length) return null;
            }
            paint(ctx, a.w, a.h, (c, x, y, dw, dh) => s.draw(c, a.x, a.y, a.w, a.h, x, y, dw, dh), mode);
            return places ? places.map((p) => new M.VideoSample(out, { timestamp: p.at, duration: p.len })) : out;
          },
        },
        audio: { codec: 'aac', ...(edited ? { process: soundEditor(M, joined) } : {}) },
      });
      if (!conversion.isValid) throw new Error('read');
      const lostSound = !!audio && conversion.discardedTracks.some((t) => t.track.type === 'audio');
      if (job.stop) throw new Error('stop');
      job.conversion = conversion;
      conversion.onProgress = (p) => progress('Making your video', p);
      await conversion.execute();
      const name = `clipfit-${id}.mp4`;
      return { file: new File([output.target.buffer], name, { type: 'video/mp4' }), lostSound };
    } finally {
      input.dispose?.();
    }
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
          if (s) { s.draw(ctx, a.x, a.y, a.w, a.h, 0, 0, w, h); s.close(); }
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
      return { file: new File([data], `clipfit-${id}.gif`, { type: 'image/gif' }), note: ` ${how.join(', ')}.${small}` };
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
      made = kind === 'gif' ? await makeGif(mine) : await makeVideo();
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
    result = made.file;
    $('make').hidden = true;
    $('done').hidden = false;
    let canShare = false;
    try { canShare = !globalThis.claude && !!navigator.canShare?.({ files: [result] }); } catch { /* not supported */ }
    $('share').hidden = !canShare;
    const gif = result.type === 'image/gif';
    $('save').textContent = gif ? 'Save GIF' : 'Save video';
    if (gif) {
      if ($('gif').src) URL.revokeObjectURL($('gif').src);
      $('gif').src = URL.createObjectURL(result);
      $('gif').hidden = false;
    }
    $('status').textContent = `Ready: ${(result.size / 1e6).toFixed(1)} MB.${made.note || ''}${made.lostSound ? " The sound couldn't be kept." : ''}`;
  };
  $('cancel').onclick = () => { if (job) { job.stop = true; job.conversion?.cancel().catch(() => {}); } };

  $('share').onclick = async () => {
    try { await navigator.share({ files: [result] }); } catch (e) { if (e.name !== 'AbortError') $('status').textContent = "Your phone couldn't share it. Save it, then post it from your gallery."; }
  };
  $('save').onclick = async () => {
    if (globalThis.claude) {
      downloads ??= await globalThis.claude.use('downloads');
      if (!downloads) { $('status').textContent = "Saving isn't available in this preview."; return; }
      try { await downloads.save({ filename: result.name, data: result }); $('status').textContent = 'Saved.'; } catch { $('status').textContent = "It wasn't saved. Press Save to try again."; }
      return;
    }
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(result), download: result.name });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    $('status').textContent = 'Saved to your downloads.';
  };

  update();
}
