{
  // The Google Form that collects ideas. If its questions are ever deleted and remade, their
  // entry numbers change: read the new ones from the form's "Get pre-filled link".
  const FORM = 'https://docs.google.com/forms/d/e/1FAIpQLSearb8C78N3FY4kX6WP86bz94uCNxnBx1kPUazywYvgY9P8og';
  const WHAT = 'entry.1949187815';
  const WHY = 'entry.1737176451';
  const $ = (id) => document.getElementById(id);

  $('idea').onsubmit = async (e) => {
    e.preventDefault();
    const what = $('what').value.trim();
    if (!what) { $('what').value = ''; $('what').reportValidity(); return; }
    $('send').disabled = true;
    $('said').textContent = 'Sending…';
    try {
      // Google doesn't let other sites read its reply, so only a lost connection shows up as an error.
      await fetch(`${FORM}/formResponse`, { method: 'POST', mode: 'no-cors', body: new URLSearchParams({ [WHAT]: what, [WHY]: $('why').value.trim() }) });
      $('idea').reset();
      $('said').textContent = 'Sent. Thank you! You can send another one.';
    } catch {
      const link = Object.assign(document.createElement('a'), { href: `${FORM}/viewform`, target: '_blank', rel: 'noopener', textContent: 'open the form instead' });
      $('said').replaceChildren("It wasn't sent. Check your connection and try again, or ", link, '.');
    }
    $('send').disabled = false;
  };
}
