/*
 Keeps every phone in the house on the same data, through Firebase's plain web address.
 Changes show at once and are sent in the background. What could not be sent waits and is tried again.
*/
const Sync = (() => {
  let house = {}, waiting = {}, code = '', onChange = () => {}, stream = null, ready = false, sending = false, ok = true;
  const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch {} };
  const read = k => { try { return JSON.parse(localStorage.getItem(k)) } catch { return null } };
  const copy = o => JSON.parse(JSON.stringify(o ?? {}));
  const url = () => `${DATABASE.replace(/\/+$/, '')}/houses/${code}.json`;

  function put(tree, path, value) {
    const keys = path.split('/').filter(Boolean);
    if (!keys.length) return copy(value);
    let o = tree;
    for (const k of keys.slice(0, -1)) o = o[k] = o[k] && typeof o[k] === 'object' ? o[k] : {};
    const last = keys.at(-1);
    if (value === null || value === undefined) delete o[last]; else o[last] = JSON.parse(JSON.stringify(value));
    return tree;
  }
  /** What the house looks like, with my unsent changes on top. */
  function data() {
    const d = copy(house);
    for (const [p, v] of Object.entries(waiting)) put(d, p, v);
    return d;
  }
  const keep = () => { store('turnsape-house-' + code, house); store('turnsape-waiting-' + code, waiting) };

  function set(changes) {
    for (const [p, v] of Object.entries(changes)) {
      // A newer change to a whole branch replaces older ones inside it
      for (const old of Object.keys(waiting)) if (old.startsWith(p + '/')) delete waiting[old];
      waiting[p] = v ?? null;
    }
    if (!DATABASE) { house = data(); waiting = {} }
    keep(); onChange(); send();
  }
  async function send() {
    if (!DATABASE || sending || !Object.keys(waiting).length) return;
    sending = true;
    const batch = { ...waiting };
    try {
      const r = await fetch(url(), { method: 'PATCH', body: JSON.stringify(batch) });
      if (!r.ok) throw new Error(r.status);
      for (const [p, v] of Object.entries(batch)) {
        house = put(house, p, v);
        if (waiting[p] === v) delete waiting[p];
      }
      ok = true; sending = false; keep(); onChange(); send();
    } catch { ok = false; sending = false; onChange(); setTimeout(send, 8000) }
  }
  function listen() {
    if (!DATABASE) { ready = true; onChange(); return }
    stream?.close();
    stream = new EventSource(url());
    const take = e => {
      const { path, data: d } = JSON.parse(e.data);
      if (e.type === 'patch') for (const [k, v] of Object.entries(d)) house = put(house, path + '/' + k, v);
      else house = put(house, path, d);
      ready = ok = true; keep(); onChange();
    };
    stream.addEventListener('put', take); stream.addEventListener('patch', take);
    stream.onopen = () => send();
    stream.onerror = () => { ok = false; onChange(); if (stream.readyState === 2) setTimeout(listen, 8000) };
  }
  function open(c, changed) {
    code = c; onChange = changed;
    house = read('turnsape-house-' + c) || {}; waiting = read('turnsape-waiting-' + c) || {};
    ready = !!house.setup; listen();
  }
  const status = () => !DATABASE ? 'local' : !ok ? 'offline' : Object.keys(waiting).length ? 'sending' : 'live';
  return { open, set, data, status, isReady: () => ready, again: () => { if (DATABASE && stream?.readyState === 2) listen(); send() } };
})();
