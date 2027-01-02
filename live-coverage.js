// "Road coverage" on the public live page: where Chuck's own radio got through on test drives.
// The Pi puts the squares in live.json ("coverage": {cell: [dLat, dLon], cells: [...]}), made
// only from the drive tests of the radio chosen in Settings > Public live page, merged into
// squares about half a mile across, with none near home (see server.py, public_coverage).
// Loaded after the app's own script (see build_live.py): it uses the app's map, mapButton and
// gradeOf. Open it straight away with ?coverage=1 (for a link in a Facebook post).
(function () {
  const RELAY = '#7c3aed', MISS = '#dc2626', WEAK = '#ea580c';
  const layer = L.layerGroup();
  let on = false, days = 0, drawn = '';
  const card = document.createElement('div');
  card.className = 'trcard covcard';
  card.id = 'roadCard';
  card.hidden = true;
  const css = document.createElement('style');
  css.textContent = '#roadCard a { color: #22d3ee; font-weight: 600; } #roadCard .sub { margin: 4px 0 6px; }';
  document.head.appendChild(css);
  document.getElementById('covCard').parentNode.appendChild(card);
  const data = () => window.__live?.L?.coverage || null;
  const dayText = d => new Date(d + 'T12:00:00').toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });

  function look(c) {
    if (!c.n) return { color: MISS, what: 'No answer here', how: `${c.x} test${c.x === 1 ? '' : 's'} from here didn’t get through.` };
    const tries = c.n + c.x, part = c.x ? ` ${c.n} of ${tries} tests got through.` : '';
    if (c.s != null) {
      const g = gradeOf(c.s), name = g[0] <= -17 ? 'Weak' : g[1];
      return { color: g[0] <= -17 ? WEAK : g[2], what: `Got through: ${name.toLowerCase()} signal`, how: `Heard straight from here (signal ${c.s.toFixed(1)} dB).${part}` };
    }
    if (c.r) return { color: RELAY, what: 'Got through by relay', how: `Passed along by ${c.via?.length ? c.via.map(esc).join(', ') : 'a relay'}.${part}` };
    return { color: '#16a34a', what: 'Got through', how: part.trim() || 'Heard from here.' };
  }
  function shown() {
    const d = data(); if (!d) return [];
    if (!days) return d.cells;
    const cut = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
    return d.cells.filter(c => c.d >= cut);
  }
  function draw() {
    const d = data(), cells = shown(), sig = JSON.stringify([days, cells]);
    if (sig !== drawn) {
      drawn = sig;
      layer.clearLayers();
      if (d) for (const c of cells) {
        const [a, b] = d.cell, k = look(c);
        L.rectangle([[c.i * a, c.j * b], [(c.i + 1) * a, (c.j + 1) * b]], { color: k.color, weight: 1, opacity: 0.9, fillColor: k.color, fillOpacity: 0.42 })
          .bindPopup(`<div class="pop"><h3>🚗 ${k.what}</h3><p>${k.how}</p><div class="about-small">Last tested ${esc(dayText(c.d))}</div></div>`).addTo(layer);
      }
    }
    const ok = cells.filter(c => c.n), relay = cells.filter(c => c.n && c.s == null && c.r).length, miss = cells.length - ok.length;
    let h = `<div class="hd"><b>🚗 Road coverage</b><select id="roadDays" aria-label="Time span">${[[0, 'all tests'], [30, 'last 30 days'], [7, 'last 7 days']]
      .map(([v, t]) => `<option value="${v}"${v === days ? ' selected' : ''}>${t}</option>`).join('')}</select><button type="button" id="roadClose" title="Close">✕</button></div>
      <div class="sub">Where a radio got through to the mesh, tested by Chuck driving around with his own radio. Each square is about half a mile.</div>`;
    if (!d) h += `<div class="note">${window.__live?.L ? 'No road tests yet. Check back soon.' : 'Loading…'}</div>`;
    else h += `<div class="big"><b>${ok.length}</b> square${ok.length === 1 ? '' : 's'} got through${relay ? ` (${relay} by relay)` : ''}${miss ? `, <b>${miss}</b> didn’t` : ''}.</div>`;
    h += `<div class="key"><span><i style="background:#16a34a"></i>Strong</span><span><i style="background:#ca8a04"></i>Good</span>
      <span><i style="background:${WEAK}"></i>Weak</span><span><i style="background:${RELAY}"></i>By relay</span><span><i style="background:${MISS}"></i>No answer</span></div>
      ${cells.length ? '<button type="button" class="drv-link" id="roadFit">Show all the squares</button>' : ''}
      <div class="note">Want your road tested? <a href="${esc(window.__LIVE_JOIN || '#')}" target="_top" rel="noopener">Ask on our Facebook page</a>.
        Squares near Chuck’s house are left off on purpose.</div>`;
    card.innerHTML = h;
    card.hidden = false;
  }
  function fit() {
    const d = data(), cells = shown(); if (!d || !cells.length) return;
    const [a, b] = d.cell;
    map.fitBounds(L.latLngBounds(cells.flatMap(c => [[c.i * a, c.j * b], [(c.i + 1) * a, (c.j + 1) * b]])).pad(0.1), { maxZoom: 14 });
  }
  function toggle(want) {
    on = want;
    btn()?.classList.toggle('on', on);
    if (on) { layer.addTo(map); drawn = ''; draw(); fit(); }
    else { map.removeLayer(layer); card.hidden = true; }
  }
  card.addEventListener('click', e => {
    if (e.target.closest('#roadClose')) toggle(false);
    if (e.target.closest('#roadFit')) fit();
  });
  card.addEventListener('change', e => { if (e.target.id === 'roadDays') { days = +e.target.value; draw(); fit(); } });
  const btn = mapButton('🛣️', 'Road coverage', 'Road coverage: where a radio got through on test drives around Corry', () => toggle(!on));
  setInterval(() => { if (on) draw(); }, 60000);
  if (/[?&]coverage=1/.test(location.search)) {
    // wait for the first live picture, then open
    const t = setInterval(() => { if (window.__live?.L) { clearInterval(t); toggle(true); } }, 500);
  }
  window.__road = { toggle, draw, get on() { return on; } };
})();
