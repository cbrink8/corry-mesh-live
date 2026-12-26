// "Corry Area Mesh right now": the public live page. The app's own page, view-only, fed from
// live.json, which the Raspberry Pi at home sends to GitHub every 5 minutes (made safe to
// publish there: rounded places, made-up radio numbers, no message text). The packets are played
// back about 5 minutes behind the newest picture (5-10 minutes behind real time, since the Pi
// sends every 5 minutes), so the streaks of light keep moving between updates.
// Loaded before the app's own script (see build_live.py). window.__LIVE_URL is set by the build.
(function () {
  const realFetch = window.fetch.bind(window);
  const BEHIND = 5 * 60;             // play back this far behind the newest picture (was 15 min until 2026-12-15)
  const STALE = 40 * 60;             // older than this: say so on the page
  let L = null, lag = null, err = '';
  const acts = new Map(), flows = new Map();   // kept across updates, by time + sender
  const real = () => Date.now() / 1000;
  const vnow = () => real() - (lag ?? 0);
  async function load() {
    try {
      const r = await realFetch(window.__LIVE_URL + '?t=' + Math.floor(Date.now() / 60000), { cache: 'no-store' });
      if (!r.ok) throw new Error(`error ${r.status}`);
      const d = await r.json();
      if (!d || d.v !== 1 || !Array.isArray(d.nodes)) throw new Error('not a live picture');
      L = d; err = '';
      for (const a of d.activity || []) acts.set(a.t + ':' + a.f, a);
      for (const f of d.flows || []) flows.set(f.time + ':' + f.from, f);
      const cut = real() - 26 * 3600;
      for (const [k, a] of acts) if (a.t < cut) acts.delete(k);
      for (const [k, f] of flows) if (f.time < cut) flows.delete(k);
      const age = real() - d.updated;
      if (lag == null || age > STALE) lag = age > STALE ? age : age + BEHIND;
      else if (vnow() < d.updated - 2 * BEHIND) lag = age + BEHIND;   // fell too far behind (a tab left asleep)
    } catch (e) { err = e.message; }
    renderBar();
  }
  function state() {
    const V = vnow();
    if (!L) return { connected: false, error: err || 'loading the live picture…', port: 'Live', me: null, now: V, nodes: [], links: [], flows: [], events: [],
      messages: [], traceroutes: [], waypoints: [], channels: [], viewOnly: true, txEnabled: false, prefs: { nicknames: {}, alerts: [], connection: { mode: 'usb', host: '' }, speak: 'off' },
      setup: { needed: false }, app: { platform: 'Live page', version: 'live', built: '' } };
    const lastBy = new Map();
    for (const a of acts.values()) if (a.t <= V && a.t > (lastBy.get(a.f) || 0)) lastBy.set(a.f, a.t);
    const nodes = L.nodes.map(n => ({ ...n, id: null, snr: null, battery: null, voltage: null, favorite: false,
      lastHeard: n.num === L.me ? V : Math.min(lastBy.get(n.num) || n.lastHeard, V) }));
    let seq = 1;
    const fl = [...flows.values()].filter(f => f.time <= V && f.time > V - 900).sort((a, b) => a.time - b.time).map(f => ({ ...f, seq: seq++ }));
    const events = fl.slice(-60).reverse().map(f => ({ time: f.time, from: f.from, port: f.port, hops: f.hops, snr: f.snr }));
    return { connected: true, error: null, port: 'Live', me: L.me, now: V, nodes, links: L.links || [], flows: fl, events,
      messages: [], traceroutes: [], waypoints: [], channels: [], viewOnly: true, txEnabled: false, trCooldown: 0,
      prefs: { nicknames: {}, alerts: [], connection: { mode: 'usb', host: '' }, speak: 'off' },
      setup: { needed: false }, app: { platform: 'Live page', version: 'live', built: '' } };
  }
  const reply = (o, status = 200) => ({ ok: status < 300, status, json: async () => o, text: async () => JSON.stringify(o) });
  window.fetch = async (input, opt = {}) => {
    const url = String(input && input.url || input);
    const path = url.replace(/^\.\//, '/');
    if (!path.startsWith('/api/')) return realFetch(input, opt);
    await first;   // the page's first look (and its weather, which goes by where the mesh is) waits for the picture
    if (path.startsWith('/api/state')) return reply(state());
    if (path.startsWith('/api/activity')) {
      const hours = Math.min(26, +(new URLSearchParams(path.split('?')[1]).get('hours') || 24)), V = vnow();
      return reply({ ok: true, now: V, me: L?.me, items: [...acts.values()].filter(a => a.t <= V && a.t >= V - hours * 3600).sort((a, b) => a.t - b.t) });
    }
    if (path.startsWith('/api/history')) return reply({ ok: true, messages: [] });
    return reply({ error: 'This is the public live page: it only shows the mesh. Get the app to use your own radio.' }, 403);
  };
  // the LIVE bar: how fresh the picture is
  function renderBar() {
    const el = document.getElementById('liveWhen'); if (!el) return;
    if (!L) { el.textContent = err ? 'The live picture isn’t available right now.' : 'Loading…'; return; }
    const age = real() - L.updated;
    el.textContent = age > STALE ? `Not updated since ${new Date(L.updated * 1000).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}`
      : `Replayed about ${Math.round((lag ?? 0) / 60)} minutes behind`;
    document.getElementById('liveDot')?.classList.toggle('stale', age > STALE);
  }
  const first = load();
  setInterval(load, 60000);
  setInterval(renderBar, 20000);
  // quiet, with no pop-ups: it's a page for looking
  localStorage.setItem('meshmap.sound', 'false');
  localStorage.setItem('meshmap.dailyOff', 'true');
  try { if (window.Notification) Notification.requestPermission = async () => 'denied'; } catch {}
  window.__live = { state, load, get L() { return L; } };
})();
