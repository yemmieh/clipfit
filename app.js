{
  const $ = (id) => document.getElementById(id);
  // max = seconds. Where published limits differ, this is the shorter, safer one.
  const TARGETS = [
    { id: 'tiktok', name: 'TikTok', w: 1080, h: 1920, max: 600 },
    { id: 'reels', name: 'Instagram Reel', w: 1080, h: 1920, max: 180 },
    { id: 'story', name: 'Instagram Story', w: 1080, h: 1920, max: 60 },
    { id: 'feed', name: 'Instagram post', w: 1080, h: 1350, max: 180 },
    { id: 'status', name: 'WhatsApp Status', w: 720, h: 1280, max: 90 },
    { id: 'shorts', name: 'YouTube Short', w: 1080, h: 1920, max: 180 },
    { id: 'facebook', name: 'Facebook Reel', w: 1080, h: 1920, max: 90 },
    { id: 'x', name: 'X', w: 1280, h: 720, max: 140 },
    { id: 'square', name: 'Square', w: 1080, h: 1080 },
  ];
  const FITS = [{ id: 'blur', name: 'Blur edges' }, { id: 'crop', name: 'Crop' }, { id: 'bars', name: 'Black bars' }];
  const MAX_BYTES = 250e6; // the finished file is held in memory, and phones have little

  let target = TARGETS[0];
  let fit = 'blur';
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
    const cover = (c, w, h, sw, sh, draw, at) => {
      const k = Math.max(w / sw, h / sh);
      draw(c, (w - sw * k) * at, (h - sh * k) * at, sw * k, sh * k);
    };
    return (ctx, sw, sh, draw, mode, at) => {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, W, H);
      if (mode === 'crop') return cover(ctx, W, H, sw, sh, draw, at);
      const k = Math.min(W / sw, H / sh);
      const w = Math.round(sw * k);
      const h = Math.round(sh * k);
      if (mode === 'blur' && (W - w > 1 || H - h > 1)) {
        // Shrinking then enlarging is a blur that works in every browser and is quick on phones.
        cover(mc, mid.width, mid.height, sw, sh, draw, 0.5);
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

  let frame;
  function draw() {
    if (file && video.readyState >= 2) frame(view.getContext('2d'), video.videoWidth, video.videoHeight, (c, x, y, w, h) => c.drawImage(video, x, y, w, h), fit, $('focus').value / 100);
    else if (!file) frame(view.getContext('2d'), 1280, 720, (c, x, y, w, h) => c.drawImage(sample, x, y, w, h), fit, $('focus').value / 100);
  }

  const from = () => +$('from').value;
  const to = () => +$('to').value;

  function update() {
    if (view.width !== target.w / 2 || view.height !== target.h / 2) {
      view.width = target.w / 2;
      view.height = target.h / 2;
      frame = makeFrame(view.width, view.height);
    }
    for (const b of $('targets').children) b.setAttribute('aria-pressed', b.dataset.id === target.id);
    for (const b of $('fits').children) b.setAttribute('aria-pressed', b.dataset.id === fit);
    $('spec').textContent = `${target.w} × ${target.h}${target.max ? `, up to ${words(target.max)}` : ''}`;
    $('slide').hidden = fit !== 'crop';
    const len = to() - from();
    $('fromtext').textContent = clock(from());
    $('totext').textContent = clock(to());
    const over = target.max && len > target.max + 0.05;
    $('length').textContent = `${clock(len)} long${over ? `. ${target.name} may cut it at ${words(target.max)}.` : ''}`;
    $('shorten').hidden = !over;
    $('shorten').textContent = `Shorten to ${words(target.max)}`;
    $('make').disabled = !file || !!job;
    draw();
  }

  // Any change makes the finished file out of date.
  function changed() {
    result = null;
    $('done').hidden = true;
    $('make').hidden = false;
    $('status').textContent = '';
    update();
  }

  function fail(message) {
    file = null;
    video.pause();
    video.removeAttribute('src');
    $('trim').hidden = $('play').hidden = true;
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
    video.src = url;
    video.load();
    $('picktext').textContent = `${f.name.length > 28 ? f.name.slice(0, 25) + '…' : f.name} (change)`;
    $('picktext').parentElement.classList.add('has');
    $('note').hidden = true;
    $('trim').hidden = true;
    $('focus').value = 50;
    changed();
    $('make').disabled = true;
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
    for (const id of ['from', 'to']) $(id).max = d;
    $('from').value = 0;
    $('to').value = d;
    $('trim').hidden = $('play').hidden = false;
    video.currentTime = 0.001; // Android shows no first frame until something seeks
    changed();
  }
  video.onseeked = video.onloadeddata = draw;
  const tick = () => {
    if (video.currentTime >= to() || video.currentTime < from() - 0.3) video.currentTime = from();
    draw();
    if (!video.paused) requestAnimationFrame(tick);
  };
  video.onplay = () => { $('play').textContent = 'Pause'; tick(); };
  video.onpause = () => { $('play').textContent = 'Play'; };
  video.onended = () => { video.currentTime = from(); video.play().catch(() => {}); };
  $('play').onclick = () => {
    if (!video.paused) return video.pause();
    if (video.currentTime < from() || video.currentTime >= to() - 0.1) video.currentTime = from();
    video.play().catch(() => {});
  };

  function cut(id) {
    const gap = Math.min(0.5, +$('to').max);
    if (to() - from() < gap) {
      if (id === 'from') $('from').value = to() - gap; else $('to').value = from() + gap;
      if (to() - from() < gap) { $('from').value = Math.max(0, to() - gap); $('to').value = from() + gap; }
    }
    video.pause();
    video.currentTime = id === 'from' ? from() : Math.max(from(), to() - 0.05);
    changed();
  }
  for (const id of ['from', 'to']) $(id).oninput = () => cut(id);
  for (const b of document.querySelectorAll('[data-cut]')) b.onclick = () => { const i = $(b.dataset.cut); i.value = +i.value + +b.dataset.by; cut(b.dataset.cut); };
  $('shorten').onclick = () => { $('to').value = from() + target.max; cut('to'); };
  $('focus').oninput = changed;

  const chips = (id, list, pick) => $(id).append(...list.map((o) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.id = o.id;
    b.textContent = o.name;
    b.onclick = () => { pick(o); changed(); };
    return b;
  }));
  chips('targets', TARGETS, (t) => { target = t; });
  chips('fits', FITS, (f) => { fit = f.id; });

  const loadScript = (src) => new Promise((ok, no) => document.head.append(Object.assign(document.createElement('script'), { src, onload: ok, onerror: () => no(new Error('load')) })));
  const SAY = {
    old: "This browser can't make videos. Open this page in an up-to-date Chrome on Android or on a computer.",
    read: "This browser can't read that video's format. Try another video, or save it as MP4 first.",
    load: 'Part of the page did not load. Check your connection and try again.',
  };

  async function make() {
    const { w, h, id } = target;
    const mode = fit;
    const at = $('focus').value / 100;
    const start = from();
    const end = to();
    if (!globalThis.VideoEncoder) throw new Error('old');
    if (!globalThis.Mediabunny) await loadScript('vendor/mediabunny.js');
    const M = Mediabunny;
    const input = new M.Input({ source: new M.BlobSource(file), formats: M.ALL_FORMATS });
    try {
      const track = await input.getPrimaryVideoTrack();
      if (!track || !(await track.canDecode())) throw new Error('read');
      const bitrate = Math.round(Math.min(w * h * 3.8, (MAX_BYTES * 8) / (end - start)));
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
      const output = new M.Output({ format: new M.Mp4OutputFormat({ fastStart: 'in-memory' }), target: new M.BufferTarget() });
      const conversion = await M.Conversion.init({
        input, output, tracks: 'primary', trim: { start, end }, showWarnings: false,
        video: {
          codec: 'avc', quality, forceTranscode: true, allowTransformationMetadata: false, keyFrameInterval: 2,
          ...(rate > 31 ? { frameRate: 30 } : {}),
          processedWidth: w, processedHeight: h,
          process: (s) => { paint(ctx, s.displayWidth, s.displayHeight, (c, x, y, dw, dh) => s.draw(c, x, y, dw, dh), mode, at); return out; },
        },
        audio: { codec: 'aac' },
      });
      if (!conversion.isValid) throw new Error('read');
      const lostSound = !!audio && conversion.discardedTracks.some((t) => t.track.type === 'audio');
      if (job.stop) throw new Error('stop');
      job.conversion = conversion;
      conversion.onProgress = (p) => { $('bar').value = p; $('status').textContent = `Making your video, ${Math.round(p * 100)}%. Keep this page open.`; };
      await conversion.execute();
      const name = `clipfit-${id}.mp4`;
      return { file: new File([output.target.buffer], name, { type: 'video/mp4' }), lostSound };
    } finally {
      input.dispose?.();
    }
  }

  $('make').onclick = async () => {
    if (!file || job) return;
    video.pause();
    job = {};
    const mine = job;
    $('make').hidden = true;
    $('working').hidden = false;
    $('bar').value = 0;
    $('status').textContent = 'Getting ready…';
    for (const el of document.querySelectorAll('fieldset,#file')) el.disabled = true;
    let lock;
    try { lock = await navigator.wakeLock?.request('screen'); } catch { /* the screen may dim, nothing else changes */ }
    let made, message;
    try {
      made = await make();
    } catch (e) {
      message = mine.stop ? 'Cancelled.' : SAY[e.message] || 'Something went wrong while making the video. Try a shorter part of it.';
      if (!mine.stop) console.error(e);
    }
    lock?.release().catch(() => {});
    job = null;
    for (const el of document.querySelectorAll('fieldset,#file')) el.disabled = false;
    $('working').hidden = true;
    changed();
    if (!made) { $('status').textContent = message; return; }
    result = made.file;
    $('make').hidden = true;
    $('done').hidden = false;
    let canShare = false;
    try { canShare = !globalThis.claude && !!navigator.canShare?.({ files: [result] }); } catch { /* not supported */ }
    $('share').hidden = !canShare;
    $('status').textContent = `Ready: ${(result.size / 1e6).toFixed(1)} MB.${made.lostSound ? " The sound couldn't be kept." : ''}`;
  };
  $('cancel').onclick = () => { if (job) { job.stop = true; job.conversion?.cancel().catch(() => {}); } };

  $('share').onclick = async () => {
    try { await navigator.share({ files: [result] }); } catch (e) { if (e.name !== 'AbortError') $('status').textContent = "Your phone couldn't share it. Save it, then post it from your gallery."; }
  };
  $('save').onclick = async () => {
    if (globalThis.claude) {
      downloads ??= await globalThis.claude.use('downloads');
      if (!downloads) { $('status').textContent = "Saving isn't available in this preview."; return; }
      try { await downloads.save({ filename: result.name, data: result }); $('status').textContent = 'Saved.'; } catch { $('status').textContent = "It wasn't saved. Press Save video to try again."; }
      return;
    }
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(result), download: result.name });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    $('status').textContent = 'Saved to your downloads.';
  };

  update();
}
