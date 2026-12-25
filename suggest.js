{
  const $ = (id) => document.getElementById(id);
  const update = () => {
    const query = new URLSearchParams({ title: $('what').value.trim(), body: $('why').value.trim() });
    $('send').href = `https://github.com/yemmieh/clipfit/issues/new?${query}`;
  };
  $('what').oninput = $('why').oninput = update;
  $('send').onclick = (e) => { if (!$('what').value.trim()) { e.preventDefault(); $('what').focus(); } };
  update(); // the browser may have kept what was typed before
}
