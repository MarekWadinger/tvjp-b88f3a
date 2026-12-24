/*
 * The user agent of the VIDAA TV's own browser, which YouTube serves its TV app to. An installed app
 * on the same TV reports a different one, which YouTube rejects. ES5 only: it runs unbuilt on the TV.
 */
window.TV_USER_AGENT =
  'Mozilla/5.0 (Linux;) AppleWebKit/537.36 (KHTML, like Gecko) ' +
  // The real version, because the engine and YouTube choose workarounds by it.
  /Chrome\/[\d.]+/.exec(navigator.userAgent)[0] +
  ' Safari/537.36 SRAF/4.0';
