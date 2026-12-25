# Marsad

**The world on one map: the news from 68 outlets, and what satellites actually see.**
Marsad (Arabic for *observatory*) groups headlines by story, follows markets and disasters, and watches 74 ports, mines, energy sites and shipping lanes from space. Everything is free and updates by itself. No account, no API key, no subscription.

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

- **Assistant.** Ask in English or French: news, prices, weather, currencies, countries, disasters, rocket launches. It answers from the sources Marsad has collected, with links, and says so when they have nothing.
- **Today.** The most covered story, a written briefing in English and French, the topics you follow and the places that look unusual from space.
- **News.** Headlines about the same event become one story, ranked by how many outlets and countries carry it. See how each outlet puts it, filter by topic, country or language, or read the news map.
- **Compare.** *Has Jorf Lasfar changed since October?* Check the dates and the area, then get before and after images, a measured answer, a confidence level and a report to save.
- **Places.** Each has a daily refreshed reading, its history, a before/after slider and its images played in sequence. You can add your own.
- **Markets.** Oil, gas, metals, food, fertilizer, currencies with a converter, crypto.
- **Live.** Disaster alerts, satellites and the Space Station, ships a day through 20 straits, earthquakes, rocket launches, space weather.
- **What is here.** Right-click any spot: weather, sea, air, known places, risks nearby, and its satellite images.
- **Countries.** Ten key figures, world rank, side-by-side comparison, and the country in the news.
- **Take it with you.** An alert feed for news readers, a launch calendar, open data files, and an installable phone app.

## What it measures

| Measure | Source | Method | Main limit |
|---|---|---|---|
| Ground change | Sentinel-2 | Per-pixel difference on clear land, after removing brightness shifts | Shows that something changed, not why |
| Vessels in view | Sentinel-1 radar | Bright compact targets against local sea level | A snapshot, not a daily total |
| Open water | Sentinel-2 | Water index | Misses muddy or salt-crusted ponds |
| Hot spots | Sentinel-2 | Short-wave infrared, as for gas flares | Only flames burning at that moment |
| Vegetation, bare ground | Sentinel-2 | Vegetation index | Follows the seasons |

A cloudy or half-covered image gives no reading rather than a guess.

## The open models

Both run on the processor of the GitHub Actions job, through [llama.cpp](https://github.com/ggml-org/llama.cpp). No key and no paid service.

| Model | Job |
|---|---|
| [NVIDIA Nemotron 3 Nano 4B](https://huggingface.co/nvidia/NVIDIA-Nemotron-3-Nano-4B-GGUF), NVIDIA Nemotron Open Model License | Writes one sentence for each important story |
| [Qwen3.5 4B](https://huggingface.co/Qwen), Apache 2.0 | Checks each new sentence, then translates it into French |

A sentence is dropped if it brings in a name, a number or a cause that the outlets did not give, tells a plan as if it were done, copies the source, or is refused by either model. The assistant uses only these sentences and the collected data; it does not write freely. Small models still make mistakes, so every sentence opens its sources.

This is a hobby-grade instrument on 10-metre images. It is not financial advice.

## How it works

Everything runs in the browser. `core/` holds the shared logic: image reading, measurements, story grouping, search and fact checks. The same code runs in two GitHub Actions jobs that publish to GitHub Pages: `site.yml` twice a day (satellites, briefing) and `fresh.yml` every hour (news and its sentences, prices, disasters, launches). An open page picks up new data by itself. Data is kept on the `data` branch. The hourly job switches itself on only while the repository is public, because that is when it is free.

```
npm test         # checks the measurements on synthetic scenes
npm run daily    # refreshes data/ on your computer (Node 22 or later)
```

To add a place, add a line to `data/trackers.json`. To add a news outlet, add a line to `scripts/sources.mjs`. Then open a pull request.

## Data and credits

Copernicus Sentinel-1 and Sentinel-2, through [Microsoft Planetary Computer](https://planetarycomputer.microsoft.com) · [Sentinel-2 cloudless](https://s2maps.eu) by EOX, contains modified Copernicus Sentinel data 2016, CC BY 4.0 · ESA WorldCover, CC BY 4.0 · NASA GIBS and EONET · USGS · [IMF PortWatch](https://portwatch.imf.org) · [CelesTrak](https://celestrak.org) · © OpenStreetMap contributors, ODbL. · NOAA · GDACS · World Bank · US EIA and IMF prices through FRED · [Open-Meteo](https://open-meteo.com) · [Exchange Rate API](https://www.exchangerate-api.com) · CoinGecko · The Space Devs · Wikipedia. Only headlines and links are kept, the articles stay with their publishers. The outlets are listed in `scripts/sources.mjs`. Each source keeps its own terms.

Bundled: MapLibre GL JS (BSD-3-Clause), satellite.js (MIT), Archivo (OFL 1.1). Licences are in `web/vendor/`.

Marsad's own code is under the [MIT licence](LICENSE).
