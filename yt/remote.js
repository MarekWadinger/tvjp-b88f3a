/*
 * Makes every way a VIDAA remote reaches a page look like the keys YouTube expects.
 * ES5 only: it runs unbuilt on the TV.
 */
(function () {
  'use strict';

  var OK = 13;
  var LEFT = 37;
  var UP = 38;
  var RIGHT = 39;
  var DOWN = 40;
  var VIDAA_BACK = 8;
  var LG_BACK = 461;
  // Moves closer together than this belong to one press of the remote.
  var PRESS_GAP = 120;
  var REPEAT_EVERY = 250;

  // In the TV's Browser the arrows move a pointer and send no keys; in an installed app they are keys.
  var pointerMode = true;
  var position = null;
  var lastMove = 0;
  var lastStep = 0;

  function send(type, code, target) {
    var event = document.createEvent('Event');
    event.initEvent(type, true, true);
    event.keyCode = event.which = code;
    event.fromRemote = true;
    target.dispatchEvent(event);
  }

  function press(code) {
    var target = document.activeElement || document.body;
    send('keydown', code, target);
    send('keyup', code, target);
  }

  function swallow(event) {
    event.preventDefault();
    event.stopImmediatePropagation();
  }

  function onKey(event) {
    if (event.fromRemote) return;
    // YouTube sends some keys on again itself; only a trusted event comes from the remote.
    if (event.isTrusted && event.keyCode >= LEFT && event.keyCode <= DOWN) pointerMode = false;
    if (event.keyCode === VIDAA_BACK) {
      swallow(event);
      send(event.type, LG_BACK, event.target);
    }
  }
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('keyup', onKey, true);

  function onMove(event) {
    var from = position;
    position = { x: event.clientX, y: event.clientY };
    if (!from) return;
    var x = position.x - from.x;
    var y = position.y - from.y;
    if (!x && !y) return;
    var now = Date.now();
    var isNewPress = now - lastMove > PRESS_GAP;
    lastMove = now;
    if (!isNewPress && now - lastStep < REPEAT_EVERY) return;
    lastStep = now;
    if (Math.abs(x) > Math.abs(y)) press(x > 0 ? RIGHT : LEFT);
    else press(y > 0 ? DOWN : UP);
  }

  ['mousemove', 'mouseover', 'mouseout', 'mousedown', 'mouseup', 'click'].forEach(function (type) {
    window.addEventListener(
      type,
      function (event) {
        // Clicks made by scripts, such as the settings panel's, must get through.
        if (!pointerMode || event.isTrusted === false) return;
        swallow(event);
        if (type === 'mousemove') onMove(event);
        if (type === 'click') press(OK);
      },
      true
    );
  });
})();
