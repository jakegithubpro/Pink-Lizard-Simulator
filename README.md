# Pink Lizard Business & Profit Simulator

A static financial planning app for Pink Lizard Power Washing. All calculations run in the browser, and data is saved in `localStorage`. There is no backend.

It is a simplified cash-flow projection, not formal accounting. The default numbers are editable estimates.

## Run locally

```bash
cd Pink-Lizard-Simulator
python3 -m http.server 8000
# open http://localhost:8000
```

You can also open `index.html` directly. You need internet access for Chart.js, Lucide and the Inter font, which load from CDNs.

## Deploy to GitHub Pages

1. Push these files to the root of a GitHub repository.
2. Go to Settings → Pages → Source: *Deploy from a branch*, then pick `main` and `/ (root)`.
3. The site goes live at `https://<user>.github.io/<repo>/`.

## Files

- `calculations.js`: the single financial engine (`compute`, `goalPlan`, `reverseAd`, `whatIfs`). Every page, chart and scenario uses it.
- `app.js`: the UI, navigation, inputs, charts, scenarios, import/export.
- `styles.css`: the styles.
- `tests.js`: engine self-check. Run it with `node tests.js`.

## Backups

Use Scenarios → Export JSON to back up your data or move it to another device. Import JSON restores it. Browser storage is per device and per browser.
