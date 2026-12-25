# Marsad

**Ask about any place on Earth and compare free satellite images of it.**
Marsad (Arabic for *observatory*) watches 74 ports, mines, energy sites and shipping lanes, and updates every day. No account, no API key, no subscription.

**[Open the live site](https://apex1s.github.io/marsad/)**, or run it on your own computer.

![Today: the places that need a look, beside the globe](docs/today.jpg)

![Jorf Lasfar a year apart, with what changed marked in blue](docs/compare.jpg)

## Run it locally

You need Python 3 and an internet connection for the images.

```
python serve.py
```

On Windows, double-click `Start Marsad.cmd`. It opens `http://localhost:8765` and is reachable from your computer only.

## What it does

- **Ask.** Write a question in English or French: *has Jorf Lasfar changed since October?* Marsad finds the place and proposes a plan. You check the dates, the area and the measure, then run it. You get before and after images, a measured answer, a confidence level and a report to save.
- **Today.** Opens on the places whose reading is far from their own recent past, what you watch, and headlines by sector.
- **Places.** Each has a daily refreshed reading, its history, a before/after slider and its images played in sequence. You can add your own.
- **Live.** Imaging satellites, ships a day through 20 straits, earthquakes, storms and fires, day and night.

## What it measures

| Measure | Source | Method | Main limit |
|---|---|---|---|
| Ground change | Sentinel-2 | Per-pixel difference on clear land, after removing brightness shifts | Shows that something changed, not why |
| Vessels in view | Sentinel-1 radar | Bright compact targets against local sea level | A snapshot, not a daily total |
| Open water | Sentinel-2 | Water index | Misses muddy or salt-crusted ponds |
| Hot spots | Sentinel-2 | Short-wave infrared, as for gas flares | Only flames burning at that moment |
| Vegetation, bare ground | Sentinel-2 | Vegetation index | Follows the seasons |

A cloudy or half-covered image gives no reading rather than a guess. The question box uses fixed rules, not a language model. On the local version, an optional button rewrites the answer with [Ollama](https://ollama.com) if you have it, and refuses text containing numbers that were not measured.

This is a hobby-grade instrument on 10-metre images. It is not financial advice.

## How it works

Everything runs in the browser. `core/` holds the image reading and the measurements, and the same code runs in the daily GitHub Actions job (`scripts/daily.mjs`), which publishes the results to GitHub Pages. History is kept on the `data` branch.

```
npm test         # checks the measurements on synthetic scenes
npm run daily    # refreshes data/ on your computer (Node 22 or later)
```

To add a place for everyone, add a line to `data/trackers.json` and open a pull request.

## Data and credits

Copernicus Sentinel-1 and Sentinel-2, through [Microsoft Planetary Computer](https://planetarycomputer.microsoft.com) · [Sentinel-2 cloudless](https://s2maps.eu) by EOX, contains modified Copernicus Sentinel data 2016, CC BY 4.0 · ESA WorldCover, CC BY 4.0 · NASA GIBS and EONET · USGS · [IMF PortWatch](https://portwatch.imf.org) · [CelesTrak](https://celestrak.org) · © OpenStreetMap contributors, ODbL. Headlines link to their publishers' RSS feeds. Each source keeps its own terms.

Bundled: MapLibre GL JS (BSD-3-Clause), satellite.js (MIT), Archivo (OFL 1.1). Licences are in `web/vendor/`.

Marsad's own code is under the [MIT licence](LICENSE).
