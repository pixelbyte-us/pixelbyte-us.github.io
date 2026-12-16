# Cable Hang Length Calculator

Enter the hanging point height and the desired capsule height from the same floor. Enter the horizontal distance in either direction, or move the slider beside the live diagram. The last measurements and unit selection are kept in this browser.

The cable end sits at the desired capsule height plus the vertical mic offset. Subtract that sum from the hanging point height to get the vertical drop. The cable length is the hypotenuse of the vertical drop and horizontal distance. For example, an 8 m anchor, 5 m cable end, and 4 m horizontal pull give a 5 m straight span in either direction.

Presets use documented body dimensions for the configurations shown. The Schoeps CMC 6 presets subtract the 3 mm of thread that the capsule covers. For a tilted mic, side-address mic, different connector, or suspension mount, measure the vertical drop from the cable end to the desired capsule position and choose **Custom Vertical Offset**. Dimension sources are linked next to the selected preset and cross-referenced in the [microphone dimension audit](microphone-dimensions.md). The calculated span runs between the endpoints of the straight cable segment.

The geometry lives in `cable-math.js`, unit conversion in `measurement-units.js`, and result formatting in `calculation-display.js`.

Run `npm test` from this folder to verify the geometry, conversions, and presets. Run `npm run test:browser` for the Chrome checks of the diagram, unit controls, and saved settings. Set `CHROME_BIN` if Chrome is installed in a different location.

To preview locally, run `python3 -m http.server 8766` from the repository root and open `http://localhost:8766/Cable%20Hang%20Calculator/`.
