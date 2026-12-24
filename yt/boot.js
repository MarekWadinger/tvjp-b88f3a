/*
 * Runs in YouTube's page before its own scripts: routes network calls through the relay and makes
 * the page's address work although it is not youtube.com. ES5 only: it runs unbuilt on the TV.
 */
(function () {
  'use strict';

  Object.defineProperty(navigator, 'userAgent', { value: TV_USER_AGENT });
  window.XMLHttpRequest = window.RelayXHR;
  // Without a native fetch the engine installs its own, built on XMLHttpRequest and so on the relay.
  window.fetch = undefined;
  // That fetch cannot stream. Without ReadableStream the player loads video with XMLHttpRequest instead.
  window.ReadableStream = undefined;

  // 'a=1; Path=/' -> cookies.a = 'a=1', kept until the app closes.
  function useMemoryCookies() {
    var cookies = {};
    Object.defineProperty(document, 'cookie', {
      get: function () {
        return Object.keys(cookies)
          .map(function (name) {
            return cookies[name];
          })
          .join('; ');
      },
      set: function (text) {
        var pair = String(text).split(';')[0];
        cookies[pair.split('=')[0]] = pair;
      }
    });
  }

  function memoryStorage() {
    var items = {};
    return {
      get length() {
        return Object.keys(items).length;
      },
      key: function (index) {
        return Object.keys(items)[index] || null;
      },
      getItem: function (key) {
        return Object.prototype.hasOwnProperty.call(items, key) ? items[key] : null;
      },
      setItem: function (key, value) {
        items[key] = String(value);
      },
      removeItem: function (key) {
        delete items[key];
      },
      clear: function () {
        items = {};
      }
    };
  }

  // A data: page may not use storage or cookies, and the engine fails without them.
  try {
    window.localStorage.getItem('');
  } catch (e) {
    ['localStorage', 'sessionStorage'].forEach(function (name) {
      // Chrome 47 ignores a new definition unless the old one is deleted first.
      delete window[name];
      Object.defineProperty(window, name, { value: memoryStorage() });
    });
    useMemoryCookies();
  }

  function mapToYouTube(constructor, property) {
    var original = Object.getOwnPropertyDescriptor(constructor.prototype, property);
    Object.defineProperty(constructor.prototype, property, {
      configurable: true,
      enumerable: true,
      get: original.get,
      set: function (url) {
        original.set.call(this, RelayXHR.toYouTube(url));
      }
    });
  }
  mapToYouTube(HTMLScriptElement, 'src');
  mapToYouTube(HTMLImageElement, 'src');
  mapToYouTube(HTMLLinkElement, 'href');

  // VIDAA's guide lists AAC but not Opus as a supported audio codec; YouTube would pick Opus.
  var supports = MediaSource.isTypeSupported.bind(MediaSource);
  if (supports('audio/mp4; codecs="mp4a.40.2"')) {
    MediaSource.isTypeSupported = function (type) {
      return !/opus|vorbis/i.test(type) && supports(type);
    };
  }

  // YouTube may name its own address ('/tv#/watch'), which history calls may not use here.
  ['pushState', 'replaceState'].forEach(function (name) {
    var original = history[name];
    history[name] = function (state, title, url) {
      if (url === undefined || url === null) return original.call(history, state, title);
      var hash = String(url).indexOf('#');
      var local = location.href.replace(/#.*$/, '');
      return original.call(history, state, title, local + (hash < 0 ? '' : String(url).slice(hash)));
    };
  });
})();
