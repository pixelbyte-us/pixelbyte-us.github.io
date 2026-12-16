# Recording Delay Calculator

Serve this folder over HTTPS for iPhone use. To preview on the same computer, run `python3 -m http.server 8765` from this folder and open `http://localhost:8765/`. The app can reopen offline after an initial visit and installation of its service worker. When releasing changes to cached files, increment the cache version in `service-worker.js`.

- **Direct / Laser** and **Angular Measurement** calculate travel time between two points. For Angular Measurement, measure both capsule heights from the same floor level.
- **Source Alignment** in Advanced uses one distance from the same sound source to each mic position. Measure to one representative point for each array. The result identifies which position arrives earlier.
- Sessions store up to **100 measurements** across reference systems. Clearing a measurement frees its slot. Older saves above the limit are kept and can be edited, but cannot add another measurement.
- Sessions stay in browser storage. **Download Session Backup** exports editable JSON. **Restore Session Backup** imports a separate copy. Browser data and backups are independent of shared PDFs.
- Local outdoor temperature comes from [Open-Meteo](https://open-meteo.com/) and is saved with the session. If the lookup fails, the app uses 20 °C. Confirm the [API terms](https://open-meteo.com/en/terms) before commercial deployment.

## Checks

Run `npm test` for unit tests and `npm run test:browser` for the Chromium smoke test. The browser test uses an isolated profile and a loopback server. Set `CHROME_BIN` if Chrome is installed in a different location.
