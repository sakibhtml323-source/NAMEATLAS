// Shared helpers for the browser suites: server lifecycle, result collection, console capture.
const { spawn } = require('child_process'), path = require('path'), fs = require('fs'), http = require('http');
const ROOT = path.resolve(__dirname, '..'); const PORT = 8765; const BASE = `http://127.0.0.1:${PORT}/NAMEATLAS/`;
let srv;
async function startServer() {
  srv = spawn('python3', [path.join(ROOT, 'tests/ghpages_server.py'), String(PORT)], { stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { await new Promise((ok, no) => http.get(BASE, r => { r.resume(); ok(); }).on('error', no)); return; } catch (e) { await new Promise(r => setTimeout(r, 100)); } }
  throw new Error('test server did not start');
}
const stopServer = () => srv && srv.kill();
const IGNORE = /^$/;   // v2.0.0: fonts are self-hosted, so no request failure is ignored any more (v1.4.0 ignored fonts.googleapis.com / fonts.gstatic.com)
function watch(page) {
  const log = { errors: [], failed: [], dialogs: [] };
  page.on('console', m => { if (m.type() === 'error' && !IGNORE.test(m.text() + (m.location().url || ''))) log.errors.push(m.text().slice(0, 200)); });
  page.on('pageerror', e => log.errors.push('pageerror: ' + String(e.message).slice(0, 200)));
  // A request the browser cancels because the page navigated away is not a failed load. It is set aside (log.cancelled) only when BOTH hold:
  // the error text is a cancellation, and a main-frame navigation began after the request did or is still in progress. Everything else still fails the test.
  let navs = 0, pending = false; const born = new WeakMap(); log.cancelled = [];
  page.on('request', r => { if (r.isNavigationRequest() && r.frame() === page.mainFrame()) { navs++; pending = true; } born.set(r, navs); });
  page.on('requestfailed', r => { if (IGNORE.test(r.url())) return; const err = (r.failure() || {}).errorText || '';
    (/ERR_ABORTED|NS_BINDING_ABORTED|cancell?ed/i.test(err) && (navs > born.get(r) || pending) ? log.cancelled : log.failed).push(r.url().slice(0, 120) + ' ' + err); });
  page.on('framenavigated', f => { if (f === page.mainFrame()) pending = false; });
  page.on('response', r => { if (r.status() >= 400 && !IGNORE.test(r.url()) && !log.expect404) log.failed.push(r.status() + ' ' + r.url().slice(0, 120)); });
  page.on('dialog', d => { if (log.accept) { log.accepted = d.message(); d.accept(); } else { log.dialogs.push(d.message()); d.dismiss(); } });
  return log;
}
module.exports = { ROOT, BASE, PORT, startServer, stopServer, watch };

// Creates the folder and writes through a temporary file, so a crash cannot leave a half-written report.
module.exports.writeReport = (file, text) => { const fs = require('fs'); fs.mkdirSync(require('path').dirname(file), { recursive: true }); fs.writeFileSync(file + '.tmp', text); fs.renameSync(file + '.tmp', file); };

// Headless machines report different RAM; <= 2 GB switches the site into its constrained mode. Pin it so results do not depend on the host.
// Tests of constrained mode add their own init script afterwards, which overrides this one.
const pwLib = require('playwright');
for (const t of ['chromium', 'firefox', 'webkit']) {
  const launch = pwLib[t].launch.bind(pwLib[t]);
  pwLib[t].launch = async (...a) => { const b = await launch(...a); const nc = b.newContext.bind(b);
    b.newContext = async (...o) => { const c = await nc(...o); await c.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'deviceMemory', { configurable: true, get: () => 8 }); }); return c; };
    return b; };
}
