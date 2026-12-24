/*
 * Start page: checks what this TV allows, then replaces itself with YouTube's TV page plus the
 * ad-blocking engine. LG TVs inject the engine themselves; VIDAA has no such thing.
 *
 * ES5 only: it runs unbuilt on the TV.
 */
(function () {
  'use strict';

  var TV_PAGE = 'https://www.youtube.com/tv';
  var here = location.href.replace(/[?#].*$/, '').replace(/[^\/]*$/, '');
  var log = document.getElementById('log');

  function say(text) {
    log.textContent += '\n' + text;
  }

  function stop(reason) {
    say('FAILED: ' + reason);
    say('Browser: ' + navigator.userAgent);
    say('Press OK to try again.');
    document.onkeydown = function (event) {
      if (event.keyCode === 13) location.reload();
    };
  }

  function request(xhr, method, url, body, done) {
    xhr.open(method, url, true);
    xhr.timeout = 20000;
    if (body) xhr.setRequestHeader('Content-Type', 'application/json');
    // YouTube takes an installed VIDAA app for a desktop browser. Pages cannot change User-Agent, but
    // YouTube also reads this header, which proxies use to pass on a device's own user agent.
    else xhr.setRequestHeader('X-OperaMini-Phone-UA', TV_USER_AGENT);
    xhr.onload = function () {
      done(xhr.status, xhr.responseText);
    };
    xhr.onerror = xhr.ontimeout = function () {
      done(0, '');
    };
    xhr.send(body);
  }

  function setting(html, name) {
    var match = new RegExp('"' + name + '":"([^"]+)"').exec(html);
    return match ? match[1] : '';
  }

  function checkApi(html) {
    var client = {
      clientName: 'TVHTML5',
      clientVersion: setting(html, 'INNERTUBE_CLIENT_VERSION'),
      hl: 'en'
    };
    var body = JSON.stringify({ context: { client: client }, browseId: 'FEtopics' });
    request(
      new RelayXHR(),
      'POST',
      'https://www.youtube.com/youtubei/v1/browse?key=' + setting(html, 'INNERTUBE_API_KEY'),
      body,
      function (status) {
        if (status !== 200) {
          stop('YouTube refused the relayed request (HTTP ' + status + ')');
          return;
        }
        say('2/2 YouTube accepts requests from the relay');
        show(html);
      }
    );
  }

  // index.single.html carries the files' text in INLINE_FILES; otherwise they are next to this page.
  function script(file) {
    if (window.INLINE_FILES) return '<script>' + INLINE_FILES[file] + '</' + 'script>';
    return '<script src="' + here + file + '"></' + 'script>';
  }

  // '<body class="x">' + script -> '<body class="x"><script ...>'
  function insertAfterTag(html, tag, addition) {
    return html.replace(new RegExp('<' + tag + '[^>]*>', 'i'), function (match) {
      return match + addition;
    });
  }

  function show(html) {
    var head =
      '<meta name="referrer" content="no-referrer">' +
      // YouTube covers a corner with this banner when the page is not on youtube.com.
      '<style>yt-debug-watermark { display: none !important; } * { cursor: none !important; }</style>' +
      script('user-agent.js') +
      script('relay.js') +
      script('boot.js') +
      script('remote.js');
    // src="/s/x.js" -> src="https://www.youtube.com/s/x.js". No <base>: it would also send the app's
    // own navigations to youtube.com, which shows old browsers an "update your browser" page.
    html = html.replace(/(\s(?:src|href)=")([^"]+)/g, function (match, start, url) {
      return start + RelayXHR.toYouTube(url);
    });
    html = insertAfterTag(html, 'head', head);
    // The engine needs <body> to exist and must run before YouTube's own code, which is in <body>.
    html = insertAfterTag(html, 'body', script('userScript.js'));
    document.open();
    document.write(html);
    document.close();
  }

  request(new XMLHttpRequest(), 'GET', TV_PAGE, null, function (status, html) {
    if (status !== 200) {
      stop('this browser may not read youtube.com (HTTP ' + status + '). Open the page as an installed app, not in the TV browser.');
    } else if (html.indexOf('id="base-js"') < 0) {
      // YouTube serves its TV app only to user agents it takes for a TV.
      stop('YouTube does not recognise this browser as a TV');
    } else {
      say('1/2 This browser can read youtube.com');
      checkApi(html);
    }
  });
})();
