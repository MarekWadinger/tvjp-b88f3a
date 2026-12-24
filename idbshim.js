// Minimal ES5 in-memory IndexedDB shim for Cobalt (which lacks IndexedDB).
// Tivio's bundleLoader falls back to a broken cloud-function path when indexedDB is
// absent; providing a working-enough IndexedDB forces it onto the real resolver path.
// Enough surface for open/transaction/objectStore get/put/add/delete/getAll + upgradeneeded.
(function () {
  if (typeof window.indexedDB !== 'undefined' && window.indexedDB) return;
  var dbs = {};
  function fire(obj, ev, detail) { var fn = obj['on' + ev]; if (typeof fn === 'function') fn(detail || { target: obj }); }
  function makeReq(getResult) {
    var req = { result: undefined, error: null, readyState: 'pending', onsuccess: null, onerror: null,
      addEventListener: function (ev, fn) { this['on' + ev] = fn; }, removeEventListener: function () {} };
    setTimeout(function () { try { req.result = getResult(); req.readyState = 'done'; fire(req, 'success'); }
      catch (e) { req.error = e; fire(req, 'error'); } }, 0);
    return req;
  }
  function makeStore(map) {
    return {
      get: function (k) { return makeReq(function () { return map.hasOwnProperty(k) ? map[k] : undefined; }); },
      put: function (v, k) { return makeReq(function () { var key = k !== undefined ? k : (v && (v.id || v.key || v.name)); map[key] = v; return key; }); },
      add: function (v, k) { return this.put(v, k); },
      delete: function (k) { return makeReq(function () { delete map[k]; }); },
      clear: function () { return makeReq(function () { Object.keys(map).forEach(function (k) { delete map[k]; }); }); },
      getAll: function () { return makeReq(function () { return Object.keys(map).map(function (k) { return map[k]; }); }); },
      getAllKeys: function () { return makeReq(function () { return Object.keys(map); }); },
      createIndex: function () { return { get: function () { return makeReq(function () { return undefined; }); } }; },
      index: function () { return { get: function () { return makeReq(function () { return undefined; }); }, getAll: function () { return makeReq(function () { return []; }); } }; },
      openCursor: function () { return makeReq(function () { return null; }); }
    };
  }
  function makeDB(name) {
    if (!dbs[name]) dbs[name] = { stores: {} };
    var state = dbs[name];
    return {
      name: name,
      objectStoreNames: { contains: function (s) { return state.stores.hasOwnProperty(s); }, get length() { return Object.keys(state.stores).length; } },
      createObjectStore: function (s) { if (!state.stores[s]) state.stores[s] = {}; return makeStore(state.stores[s]); },
      deleteObjectStore: function (s) { delete state.stores[s]; },
      transaction: function () {
        var tx = { oncomplete: null, onerror: null, onabort: null, abort: function () {},
          objectStore: function (s) { if (!state.stores[s]) state.stores[s] = {}; return makeStore(state.stores[s]); } };
        setTimeout(function () { fire(tx, 'complete'); }, 10);
        return tx;
      },
      close: function () {}
    };
  }
  window.indexedDB = {
    open: function (name) {
      var isNew = !dbs[name];
      var db = makeDB(name);
      var req = { result: db, error: null, onsuccess: null, onerror: null, onupgradeneeded: null,
        addEventListener: function (ev, fn) { this['on' + ev] = fn; } };
      setTimeout(function () {
        if (isNew) fire(req, 'upgradeneeded', { target: req, oldVersion: 0, newVersion: 1 });
        fire(req, 'success');
      }, 0);
      return req;
    },
    deleteDatabase: function (name) { return makeReq(function () { delete dbs[name]; }); }
  };
  if (typeof window.IDBKeyRange === 'undefined') window.IDBKeyRange = { only: function (v) { return { only: v }; }, bound: function () { return {}; }, lowerBound: function () { return {}; }, upperBound: function () { return {}; } };
  // Tivio's isIndexedDbSupported() checks that ALL these globals are non-null, else it takes the
  // broken cloudfn path. Dummy constructors satisfy the presence check; real use goes through
  // indexedDB.open above.
  var NEED = ['IDBCursor','IDBCursorWithValue','IDBDatabase','IDBFactory','IDBIndex','IDBObjectStore','IDBOpenDBRequest','IDBRequest','IDBTransaction','IDBVersionChangeEvent'];
  for (var _i = 0; _i < NEED.length; _i++) { if (window[NEED[_i]] == null) { try { window[NEED[_i]] = function () {}; } catch (e) {} } }
})();
