# Stats Canada Vector Visualizer

A Chrome Extension (Manifest V3) that lets you visualize Statistics Canada time-series by Vector ID directly in the browser side panel. Add multiple vectors, compare them on an interactive Vega-Lite chart, tweak markers, limit to the latest N periods, and save/load named views.

---

## Highlights

- **Fast time-series charts**
- **Multiple vectors at once**
- **Saved views**
- **Latest N periods filter**
- **Point markers and sizes**
- **Clean, responsive UI**
- **Privacy-friendly**

---

## Features

- **Add vectors by ID**
  Enter any Statistics Canada Vector ID (e.g., `32164132`) to fetch and plot its time-series.

- **Compare multiple vectors**
  Add several Vector IDs; each series is colored and labeled in the legend for easy comparison.

- **Saved views**
  Save the current set of vectors and visualization settings (latest N, point markers, point size) with a name. Load and delete views anytime. Views are stored locally using `chrome.storage.local`.

- **Latest N periods**
  Choose how many of the most recent periods to request for each vector and quickly refetch using the Update button. Range: 1–500 (defaults to 100).

- **Point markers and sizes**
  Toggle ring markers on/off and adjust their size to improve readability for dense series.

- **Cube title awareness**
  The extension resolves the underlying product/cube metadata for loaded vectors and displays the cube title(s) above the chart when available.

- **Responsive, resizable chart**
  The chart auto-fits to the panel and is resizable for better viewing.

- **Clear and remove**
  Remove individual vectors using chip controls or clear all with a single click.

---

## How it works

- **APIs used**
  - Data: `https://www150.statcan.gc.ca/t1/wds/rest/getDataFromVectorsAndLatestNPeriods`
  - Series metadata: `https://www150.statcan.gc.ca/t1/wds/rest/getSeriesInfoFromVector`
  - Cube metadata: `https://www150.statcan.gc.ca/t1/wds/rest/getCubeMetadata`

- **Rendering**
  The side panel sends a Vega-Lite spec to a sandboxed iframe (`sandbox.html`) via `postMessage`. The iframe renders using `vega`, `vega-lite`, and `vega-embed` shipped locally in `lib/`.

---

## Permissions and privacy

- **Permissions** (from `manifest.json`)
  - `sidePanel`: provides the side panel UI.
  - `activeTab`: reserved for potential future enhancements (current version does not scrape or alter pages).
  - `storage`: persist saved views locally.

- **Host permissions**
  - `https://www150.statcan.gc.ca/` for calling Statistics Canada WDS endpoints.

- **Privacy**
  - No analytics, tracking, or external telemetry.
  - Data requests go only to Statistics Canada domains listed in host permissions.
  - Saved views are stored locally in your browser via `chrome.storage.local`.

---

## Installation

### From the Chrome Web Store

- Use this short description (suggested):
  "Visualize Statistics Canada time series by Vector ID in a resizable Chrome side panel. Save, load, and compare multiple vectors."

- Full description (suggested) is provided below under [Store listing copy](#store-listing-copy).

### From source (developer install)

1. Download or clone this repository.
2. Open Chrome and go to `chrome://extensions`.
3. Toggle on "Developer mode" (top-right).
4. Click "Load unpacked" and select the folder:
   `c:/Users/olegc/Tools/Stats Canada Extension/`
5. The extension icon will appear in Chrome. Click it to open the side panel.

---

## Usage

1. Click the extension action button to open the side panel.
2. In the input, enter a Statistics Canada Vector ID (e.g., `32164132`).
3. Click "Add Vector" to fetch and plot the series.
4. Repeat to add more vectors. Use the chip “×” to remove any, or "Clear All" to reset.
5. Use footer controls:
   - Toggle "Show data point rings".
   - Adjust "Point size".
   - Set "Latest periods" and click "Update" to refetch all loaded vectors with the new limit.
6. Save/load views:
   - Type a view name and click "Save".
   - Pick a saved view from the dropdown, then "Load".
   - "Delete" removes the selected view.

Tips:
- If a vector fails to load, check for typos or try again later in case of API downtime.
- You can hover the legend to identify series by color and title.

---

## What is a Vector ID?

A Vector ID is Statistics Canada’s identifier for a specific time-series. You can find Vector IDs in Statistics Canada’s data tables and metadata. Paste any valid Vector ID into the extension to visualize its history.

---

## Screenshots

You can add screenshots or a short GIF here to showcase the UI.

- `docs/screenshot-1.png`: Side panel with multiple vectors
- `docs/screenshot-2.png`: Saved views and footer controls

(Add these files to the repo if you want them to appear on GitHub and in the Web Store listing.)

---

## Store listing copy

- **Short description** (<=132 chars)
  Visualize Statistics Canada time series by Vector ID in a resizable Chrome side panel. Save, load, and compare multiple vectors.

- **Full description**
  Bring Statistics Canada time-series into a clean, interactive chart right inside Chrome’s side panel. Just paste a Vector ID and click Add. Add multiple vectors to compare, toggle data point rings, adjust marker sizes, limit to the latest N periods, and save or load named views for quick retrieval.

  Key features:
  - Add one or many Vector IDs and compare trends.
  - Toggle ring markers and adjust sizes for clarity.
  - Limit to the latest N periods for faster, focused plots.
  - Save and load named views (stored locally).
  - Cube-aware titles shown above the chart when available.
  - Resizable, responsive chart powered by Vega-Lite.
  - Privacy-friendly: no tracking; only contacts Statistics Canada APIs.

  This is an open, side-panel tool for quick visualization and comparison of official Statistics Canada time-series.

---

## Development

- **Project structure**
  - `manifest.json`: MV3 manifest, permissions, side panel config, sandbox page.
  - `background.js`: Opens the side panel when the extension action is clicked.
  - `sidepanel.html`: Side panel UI and controls.
  - `sidepanel.css`: Modern, responsive styling (light/dark mode).
  - `sidepanel.js`: Fetches data/metadata, manages views, and builds Vega-Lite specs.
  - `sandbox.html`: Sandboxed chart renderer that receives specs via `postMessage` and renders with `vega-embed`.
  - `lib/`: Bundled `vega`, `vega-lite`, `vega-embed` scripts.

- **Stack**
  - Chrome Extensions (Manifest V3, side panel)
  - Statistics Canada Web Data Service (WDS)
  - Vega-Lite for visualization (rendered via `vega-embed`)

- **Local development**
  - No build step required; load unpacked as-is.
  - Edits to HTML/CSS/JS are reflected after reloading the extension.

---

## Known limitations

- Vector IDs must be valid and available via the WDS endpoints.
- The "activeTab" permission is not used in the current version but reserved for future enhancements.
- Charts are optimized for typical time-series sizes; extremely large series may be slow.

---

## Support and feedback

- Open an issue or discussion in this repository.
- Contributions and suggestions are welcome.

---

## License

Add your preferred license here (e.g., MIT). If you need help choosing a license, see https://choosealicense.com.
