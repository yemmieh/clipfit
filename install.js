{
  navigator.serviceWorker?.register('sw.js').catch(() => {}); // without it the site still works online
  globalThis.caches?.delete('clipfit').catch(() => {}); // saved under the site's old name
  const button = document.getElementById('install');
  let ask = null;
  // Only browsers that can install the site send this, and not once it is installed.
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ask = e; button.hidden = false; });
  addEventListener('appinstalled', () => { button.hidden = true; });
  button.onclick = async () => {
    const now = ask;
    if (!now) return;
    ask = null; // each offer can be used once
    button.hidden = true;
    await now.prompt();
  };
}
