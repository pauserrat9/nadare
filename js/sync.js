'use strict';
/* Pure three-way merge between the routes on this device (local), in the account (remote)
   and what both agreed on last time (base: id -> signature). No DOM, no network: tested in test/sync.test.js. */
(function (root) {
  function hash(s) { let a = 0x811c9dc5, b = 0x01000193; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b ^ c, 0x85ebca6b); } return (a >>> 0).toString(36) + '-' + (b >>> 0).toString(36); }
  /* the app treats folder + name as a route's identity, so the same route gets the same id on every device */
  const routeId = r => hash((r.g || '') + '\n' + r.name);
  const stable = v => Array.isArray(v) ? v.map(stable) : v && typeof v === 'object' ? Object.keys(v).sort().reduce((o, k) => (v[k] === undefined ? o : (o[k] = stable(v[k]), o)), {}) : v;
  const sig = r => r && hash(JSON.stringify(stable([r.name, r.g || '', r.zone || null, r.coords, r.meta || {}])));
  function merge(local, remote, base) {
    const L = new Map(local.map(r => [routeId(r), r])), R = new Map(remote.map(r => [routeId(r), r]));
    const out = new Map(L), next = {}, put = [], del = [];
    for (const id of new Set([...L.keys(), ...R.keys(), ...Object.keys(base)])) {
      const l = L.get(id), r = R.get(id), b = base[id], sl = sig(l), sr = sig(r);
      let win;
      if (sl === sr) win = l;
      else if (sl === b) { win = r; if (r) out.set(id, r); else out.delete(id); }
      else if (sr === b || !r || (l && (l.t || 0) >= (r.t || 0))) { win = l; if (l) put.push([id, l]); else del.push(id); }
      else { win = r; out.set(id, r); }
      if (win) next[id] = sig(win);
    }
    const seen = new Set(), routes = [];
    for (const r of local) { const id = routeId(r); if (out.has(id) && !seen.has(id)) { seen.add(id); routes.push(out.get(id)); } }
    const fresh = [...out].filter(([id]) => !seen.has(id)).map(x => x[1]).sort((a, b) => (b.t || 0) - (a.t || 0));
    return {routes: fresh.concat(routes), base: next, put, del};
  }
  const api = {hash, routeId, sig, merge};
  if (typeof module !== 'undefined') module.exports = api; else root.Sync = api;
})(this);
