// Proves the harness still reports real failed requests and only sets aside navigation cancellations.
const assert = require('assert'); const { watch } = require('./browser_lib');
const h = {}; const frame = {}; const log = watch({ on: (e, f) => { h[e] = f; }, mainFrame: () => frame });
const req = (url, err, nav = false) => ({ url: () => url, failure: () => ({ errorText: err }), isNavigationRequest: () => nav, frame: () => frame });
const a = req('a', 'net::ERR_ABORTED'); h.request(a); h.requestfailed(a);                       // cancelled, no navigation: a failure
const b = req('b', 'Load request cancelled'); h.request(b); h.request(req('page2', '', true)); h.requestfailed(b);   // navigation after it: set aside
const c = req('c', 'net::ERR_CONNECTION_REFUSED'); h.request(c); h.request(req('page3', '', true)); h.requestfailed(c); // real error: a failure
assert.deepStrictEqual(log.failed.map(x => x.split(' ')[0]), ['a', 'c']); assert.deepStrictEqual(log.cancelled.map(x => x.split(' ')[0]), ['b']);
h.framenavigated(frame); const d = req('d', 'NS_BINDING_ABORTED'); h.request(d); h.requestfailed(d);      // after the page committed: a failure again
h.request(req('page4', '', true)); const e = req('e', 'NS_BINDING_ABORTED'); h.request(e); h.requestfailed(e);   // sent while leaving the page: set aside
assert.deepStrictEqual(log.failed.map(x => x.split(' ')[0]), ['a', 'c', 'd']); assert.deepStrictEqual(log.cancelled.map(x => x.split(' ')[0]), ['b', 'e']);
console.log('failure tracking: PASS');
