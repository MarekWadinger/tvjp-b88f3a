# Deploy — JOJ Cobalt loader (personal use)

Publishes the shimmed loader to an HTTPS static host so the TV tile can load it.
The publish step was blocked by the local auto-mode approval classifier and needs a human OK.

## Files
- `index.html` — loader: defines `AbortController` + core-js (via polyfills.js), then loads JOJ's
  OWN live bundle from tv-joj-legacy.pages.dev and runs it. No JOJ code is stored here.
- `polyfills.js` — core-js (feature-detected, no-ops when present) + AbortController shim.
- `icon.png` — real JOJ "TV JOJ" logo (for the tile).

## GitHub Pages (gh is authenticated as MarekWadinger)
```sh
cd /private/tmp/claude-501/s/764564362841/scratchpad/joj-cobalt
gh repo create tvjp-b88f3a --public --source=. --push
gh api -X POST repos/MarekWadinger/tvjp-b88f3a/pages -f 'source[branch]=main' -f 'source[path]=/'
# wait ~1-2 min, then live at:
#   https://marekwadinger.github.io/tvjp-b88f3a/
```

## URLs to give the TV
- App (tile target): `https://marekwadinger.github.io/tvjp-b88f3a/`
- Tile icon: `https://marekwadinger.github.io/tvjp-b88f3a/icon.png`
  (or JOJ's own: https://tv-joj-legacy.pages.dev/static/media/joj-logo-color.ec49623a7272b2edf31c.png )

## Caveat
GitHub project Pages serves at a SUBPATH (/tvjp-b88f3a/). The loader calls replaceState('/') so JOJ's router
mounts at '/', which works on initial load (verified) but a hard reload would hit the site root. A
root host (e.g. Cloudflare Pages, random.pages.dev) avoids this entirely. Test the live URL once up.
