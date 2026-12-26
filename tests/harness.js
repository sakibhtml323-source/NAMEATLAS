// Loads the REAL js/core.js into a sandbox with a small DOM, localStorage and a fetch that serves the real project files.
// Failure injection lets tests simulate missing files, HTTP errors, invalid JSON and network loss.
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
function makeEnv(opts = {}) {
  const els = {}, fetchLog = [];
  const mkEl = tag => ({ tag, children: [], attrs: {}, listeners: {}, style: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    set id(v) { this._id = v; }, get id() { return this._id; },
    setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k]; }, removeAttribute() {},
    addEventListener(e, f) { (this.listeners[e] = this.listeners[e] || []).push(f); },
    appendChild(c) { this.children.push(c); if (c._id) els[c._id] = c; return c; }, prepend(c) { this.children.unshift(c); if (c._id) els[c._id] = c; } });
  const body = mkEl('body');
  const document = { getElementsByTagName: () => [{ src: 'http://localhost/NAMEATLAS/js/core.js' }], getElementById: id => els[id] || null,
    createElement: mkEl, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, body, currentScript: null };
  const store = new Map();
  const localStorage = { getItem: k => (opts.storageThrows ? (() => { throw new Error('denied'); })() : store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { if (opts.storageThrows) throw new Error('denied'); store.set(k, String(v)); }, removeItem: k => store.delete(k) };
  const fetch = async url => {
    fetchLog.push(url);
    const u = new URL(url); const p = decodeURIComponent(u.pathname).replace(/^\/NAMEATLAS\//, '');
    const mode = opts.fail && opts.fail(p);
    if (mode === 'network') throw new TypeError('Failed to fetch');
    if (mode === 404) return { ok: false, status: 404, json: async () => { throw new Error('x'); }, text: async () => '' };
    let text;
    try { text = fs.readFileSync(path.join(ROOT, p), 'utf8'); } catch (e) { return { ok: false, status: 404, json: async () => { throw new Error('x'); }, text: async () => '' }; }
    if (mode === 'badjson') text = '{not json';
    if (typeof mode === 'function') text = mode(text);
    return { ok: true, status: 200, json: async () => JSON.parse(text), text: async () => text };
  };
  const toasts = [];
  const sandbox = { document, window: { location: { href: 'http://localhost/NAMEATLAS/pages/baby-names.html', pathname: '/NAMEATLAS/pages/baby-names.html' } },
    localStorage, fetch, URL, URLSearchParams, console: opts.quiet === false ? console : { log() {}, warn() {}, error() {} }, setTimeout, clearTimeout,
    navigator: {}, Intl, location: { reload() { toasts.push('reload'); } }, Blob, MutationObserver: class { observe() {} } };
  vm.createContext(sandbox);
  const code = fs.readFileSync(path.join(ROOT, 'js/core.js'), 'utf8');
  vm.runInContext(code + '\n;globalThis.__NA = NameAtlas;', sandbox);
  return { NA: sandbox.__NA, els, fetchLog, store, localStorage, toasts, document };
}
module.exports = { makeEnv, ROOT };
