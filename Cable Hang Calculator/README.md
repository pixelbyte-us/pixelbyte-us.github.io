# Cable Hang Length Calculator

[Read the Cable Hang Calculator manual](manual.html).

The calculator derives the straight span from the endpoint geometry and optionally estimates the sag of a single free span. The manual covers measurements, defaults, and the calculation.

The geometry lives in `cable-math.js`, unit conversion in `measurement-units.js`, and result formatting in `calculation-display.js`.

Run `npm test` from this folder to verify the geometry, conversions, and presets. Run `npm run test:browser` for the Chrome checks of the diagram, unit controls, and saved settings. Set `CHROME_BIN` if Chrome is installed in a different location.

To preview locally, run `python3 -m http.server 8766` from the repository root and open `http://localhost:8766/Cable%20Hang%20Calculator/`.
