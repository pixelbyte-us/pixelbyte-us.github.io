# Recording Delay Calculator

[Read the Recording Delay Calculator manual](manual.html).

Serve the app over HTTPS for iPhone use. To preview locally, run `python3 -m http.server 8765 --bind 127.0.0.1` from the repository root and open `http://127.0.0.1:8765/Delay%20Calculator/`. The app can reopen offline after an initial visit and installation of its service worker. When releasing changes to cached files, increment the cache version in `service-worker.js`.

## Checks

Geometry and acoustic calculations live in `acoustic-math.js`, unit conversion in `measurement-units.js`, and the equation text in `calculation-display.js`. The calculation modules take distances in meters and angles in degrees.

Run `npm test` for unit tests and `npm run test:browser` for the Chromium smoke test. The browser test uses an isolated profile and a loopback server. Set `CHROME_BIN` if Chrome is installed in a different location.
