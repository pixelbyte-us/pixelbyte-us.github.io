# Recording Delay Calculator

Serve this folder over HTTPS for iPhone use. To preview on the same computer, run `python3 -m http.server 8765` from this folder and open `http://localhost:8765/`. The app can reopen offline after an initial visit and installation of its service worker. When releasing changes to cached files, increment the cache version in `service-worker.js`.

- **Direct / Laser** and **Angular Measurement** calculate travel time between two points. For Angular Measurement, measure both capsule heights from the same floor level.
- Each new session has one main system. Set its technique and stand height under **Microphone Points**, then use **Add Secondary Array** for stereo, surround, or immersive techniques or **Add Spot** for an instrument. Angular Measurements use the shared main system height.
- Advanced mode saves the untitled session automatically. Type a name in the session field or choose a saved session from its suggestions or the picker under **Session Details**. Editing a saved name creates a separate copy. **New Session** opens a blank session and keeps the previous one.
- **Reset Session** clears the active session after confirmation and leaves a blank main system. Other saved sessions remain available.
- Sessions store up to **100 measurements** across reference systems. Clearing a measurement frees its slot. Older saves above the limit are kept and can be edited, but cannot add another measurement.
- Sessions stay in browser storage. **Download Session Backup** exports editable JSON. **Restore Session Backup** imports a separate copy. Browser data and backups are independent of shared PDFs.
- Sessions and backups save the recording date, venue, and approximate device coordinates when location is available. PDFs use those saved details. Local outdoor temperature comes from [Open-Meteo](https://open-meteo.com/) and is also saved with the session. If the temperature lookup fails, the app uses 20 °C. Confirm the [API terms](https://open-meteo.com/en/terms) before commercial deployment.

## Checks

Geometry and acoustic calculations live in `acoustic-math.js`, unit conversion in `measurement-units.js`, and the equation text in `calculation-display.js`. The calculation modules take distances in meters, angles in degrees, and air temperature in Celsius.

Run `npm test` for unit tests and `npm run test:browser` for the Chromium smoke test. The browser test uses an isolated profile and a loopback server. Set `CHROME_BIN` if Chrome is installed in a different location.
