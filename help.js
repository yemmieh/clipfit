{
  const $ = (id) => document.getElementById(id);
  const topics = [...document.querySelectorAll('details')].map((el) => ({ el, text: `${el.textContent} ${el.dataset.words}`.toLowerCase() }));

  // Marks each place a word appears, without touching links or bold text around it.
  function mark(el, words) {
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walk.nextNode()) nodes.push(walk.currentNode);
    const any = new RegExp(`(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi');
    for (const node of nodes) {
      const bits = node.data.split(any);
      if (bits.length > 1) node.replaceWith(...bits.map((b, i) => (i % 2 ? Object.assign(document.createElement('mark'), { textContent: b }) : b)));
    }
  }

  function search() {
    for (const m of document.querySelectorAll('mark')) { const p = m.parentNode; m.replaceWith(m.textContent); p.normalize(); }
    const words = $('find').value.toLowerCase().split(/\s+/).filter(Boolean);
    let hits = 0;
    for (const { el, text } of topics) {
      const hit = words.every((w) => text.includes(w));
      el.hidden = !hit;
      el.open = hit && words.length > 0;
      if (el.open) { hits++; mark(el, words); }
    }
    if (words.length && !hits) {
      const link = Object.assign(document.createElement('a'), { href: 'suggest.html', textContent: 'Suggest it as a feature' });
      $('found').replaceChildren('Nothing matches. Try another word. ', link);
    } else $('found').textContent = words.length ? `${hits} topic${hits > 1 ? 's' : ''} found` : '';
  }
  $('find').oninput = search;
  $('finder').hidden = false;
  if ($('find').value) search(); // the browser may have kept the last search

  // help.html#gifs opens that topic.
  const jump = () => { const el = topics.find((t) => `#${t.el.id}` === location.hash)?.el; if (el) { el.open = true; el.scrollIntoView(); } };
  addEventListener('hashchange', jump);
  jump();
}
