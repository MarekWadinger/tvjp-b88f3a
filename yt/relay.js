/*
 * Replaces XMLHttpRequest with one that sends every request from a sandboxed iframe.
 *
 * YouTube's API answers 403 when the Origin header names another site or is "file://", but accepts
 * "Origin: null", which is what a sandboxed iframe sends. The browser must not enforce CORS for this to work.
 *
 * ES5 only: it runs unbuilt on the TV.
 */
(function () {
  'use strict';

  var YOUTUBE = 'https://www.youtube.com';
  // This page's own address, as YouTube's scripts build it: 'http://tv-app/', 'https://tv-app/', 'file:///'.
  var LOCAL = new RegExp('^(https?|file)://' + location.host.replace(/[.\[\]]/g, '\\$&') + '/', 'i');
  var pending = {};
  var lastId = 0;
  var queue = [];
  var frame = null;
  var ready = false;

  // Runs inside the iframe: its source text is copied there, so it can use nothing from outside.
  function relayMain() {
    var running = {};
    function send(message, transfer) {
      parent.postMessage(message, '*', transfer || []);
    }
    addEventListener('message', function (event) {
      var job = event.data;
      if (event.source !== parent || !job || !job.relay) return;
      if (job.abort) {
        if (running[job.relay]) running[job.relay].abort();
        delete running[job.relay];
        return;
      }
      var xhr = (running[job.relay] = new XMLHttpRequest());
      function finish(outcome) {
        delete running[job.relay];
        var body = outcome === 'load' ? xhr.response : null;
        send(
          {
            relay: job.relay,
            outcome: outcome,
            status: xhr.status,
            statusText: xhr.statusText,
            headers: xhr.getAllResponseHeaders() || '',
            url: xhr.responseURL,
            body: body
          },
          body instanceof ArrayBuffer ? [body] : []
        );
      }
      xhr.onload = finish.bind(null, 'load');
      xhr.onerror = finish.bind(null, 'error');
      xhr.ontimeout = finish.bind(null, 'timeout');
      xhr.onprogress = function (e) {
        send({ relay: job.relay, outcome: 'progress', loaded: e.loaded, total: e.total });
      };
      try {
        xhr.open(job.method, job.url, true);
        xhr.responseType = job.binary ? 'arraybuffer' : 'text';
        xhr.timeout = job.timeout;
        xhr.withCredentials = job.credentials;
        job.headers.forEach(function (h) {
          xhr.setRequestHeader(h[0], h[1]);
        });
        xhr.send(job.body);
      } catch (e) {
        finish('error');
      }
    });
    send({ relay: 'ready' });
  }

  function startFrame() {
    frame = document.createElement('iframe');
    frame.setAttribute('sandbox', 'allow-scripts');
    frame.style.display = 'none';
    frame.srcdoc =
      '<meta name="referrer" content="no-referrer"><script>(' + relayMain + ')()</' + 'script>';
    document.documentElement.appendChild(frame);
  }

  function post(message) {
    if (ready) frame.contentWindow.postMessage(message, '*');
    else queue.push(message);
  }

  addEventListener('message', function (event) {
    var reply = event.data;
    if (!frame || event.source !== frame.contentWindow || !reply || !reply.relay) return;
    // The player listens for messages too and must not see these.
    event.stopImmediatePropagation();
    if (reply.relay === 'ready') {
      ready = true;
      queue.splice(0).forEach(post);
    } else if (pending[reply.relay]) {
      pending[reply.relay]._receive(reply);
    }
  });

  // '/s/x.js', 's/x.js' and 'http://tv-app/s/x.js' -> 'https://www.youtube.com/s/x.js'
  function toYouTube(url) {
    url = String(url);
    if (!url || url.charAt(0) === '#') return url;
    if (url.indexOf('//') === 0) return 'https:' + url;
    if (LOCAL.test(url)) return url.replace(LOCAL, YOUTUBE + '/');
    if (/^[a-z][a-z0-9+.-]*:/i.test(url)) return url;
    return YOUTUBE + '/' + url.replace(/^\//, '');
  }

  function RelayXHR() {
    this._listeners = {};
    this.upload = { addEventListener: function () {}, removeEventListener: function () {} };
    this.timeout = 0;
    this.withCredentials = false;
    this.responseType = '';
    this._reset(0);
  }

  var proto = RelayXHR.prototype;
  ['UNSENT', 'OPENED', 'HEADERS_RECEIVED', 'LOADING', 'DONE'].forEach(function (name, value) {
    RelayXHR[name] = proto[name] = value;
  });

  proto._reset = function (state) {
    this.readyState = state;
    this.status = 0;
    this.statusText = this.responseURL = this.responseText = this._responseHeaders = '';
    this.response = this.responseType && this.responseType !== 'text' ? null : '';
    this.responseXML = null;
  };

  proto.addEventListener = function (type, listener) {
    var list = this._listeners[type] || (this._listeners[type] = []);
    if (listener && list.indexOf(listener) < 0) list.push(listener);
  };

  proto.removeEventListener = function (type, listener) {
    this._listeners[type] = (this._listeners[type] || []).filter(function (l) {
      return l !== listener;
    });
  };

  proto._emit = function (type, loaded, total) {
    var self = this;
    var event = {
      type: type,
      target: self,
      currentTarget: self,
      loaded: loaded || 0,
      total: total || 0,
      lengthComputable: !!total
    };
    [self['on' + type]].concat(self._listeners[type] || []).forEach(function (listener) {
      if (!listener) return;
      // One failing listener must not stop the others, as with real events.
      try {
        if (listener.handleEvent) listener.handleEvent(event);
        else listener.call(self, event);
      } catch (e) {
        setTimeout(function () {
          throw e;
        });
      }
    });
  };

  proto._setState = function (state) {
    this.readyState = state;
    this._emit('readystatechange');
  };

  proto.open = function (method, url) {
    this.abort();
    this._reset(0);
    this._method = method;
    this._url = toYouTube(url);
    this._requestHeaders = [];
    this._setState(1);
  };

  proto.setRequestHeader = function (name, value) {
    this._requestHeaders.push([String(name), String(value)]);
  };

  proto.send = function (body) {
    this._id = ++lastId;
    pending[this._id] = this;
    this._emit('loadstart');
    post({
      relay: this._id,
      method: this._method,
      url: this._url,
      headers: this._requestHeaders,
      body: body === undefined ? null : body,
      binary: /^(arraybuffer|blob)$/.test(this.responseType),
      timeout: this.timeout,
      credentials: !!this.withCredentials
    });
  };

  proto.abort = function () {
    if (!this._id) return;
    post({ relay: this._id, abort: true });
    delete pending[this._id];
    this._id = 0;
    this._reset(4);
    this._emit('readystatechange');
    this._emit('abort');
    this._emit('loadend');
    this.readyState = 0;
  };

  proto._receive = function (reply) {
    if (reply.outcome === 'progress') {
      this._emit('progress', reply.loaded, reply.total);
      return;
    }
    delete pending[this._id];
    this._id = 0;
    if (reply.outcome === 'load') {
      this.status = reply.status;
      this.statusText = reply.statusText;
      this.responseURL = reply.url || this._url;
      this._responseHeaders = reply.headers;
      this._setState(2);
      this._setBody(reply.body);
    }
    this._setState(4);
    this._emit(reply.outcome);
    this._emit('loadend');
  };

  proto._setBody = function (body) {
    if (this.responseType === 'blob') {
      body = new Blob([body], { type: this.getResponseHeader('content-type') || '' });
    } else if (this.responseType === 'json') {
      try {
        body = JSON.parse(body);
      } catch (e) {
        body = null;
      }
    } else if (this.responseType !== 'arraybuffer') {
      this.responseText = body;
    }
    this.response = body;
  };

  proto.getAllResponseHeaders = function () {
    return this._responseHeaders;
  };

  proto.getResponseHeader = function (name) {
    var prefix = name.toLowerCase() + ':';
    var values = this._responseHeaders
      .split(/\r?\n/)
      .filter(function (line) {
        return line.toLowerCase().indexOf(prefix) === 0;
      })
      .map(function (line) {
        return line.slice(prefix.length).trim();
      });
    return values.length ? values.join(', ') : null;
  };

  proto.overrideMimeType = function () {};

  RelayXHR.toYouTube = toYouTube;
  window.RelayXHR = RelayXHR;
  startFrame();
})();
