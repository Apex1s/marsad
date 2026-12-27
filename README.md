# Marsad

**The world on one map: news from 210 outlets in over 70 countries, new laws, trade, tensions, and what satellites actually see.**
Marsad (Arabic for *observatory*) groups headlines by story, follows markets and disasters, and watches 74 ports, mines, energy sites and shipping lanes from space. Everything is free and updates by itself. No account, no API key, no subscription.

**[Open the live site](https://apex1s.github.io/marsad/)**, or run it on your own computer.

![Today: the places that need a look, beside the globe](docs/today.jpg)

![Morocco: travel advice, key figures, trade, ports and laws](docs/country.jpg)

![Jorf Lasfar to Paradip with the Suez Canal closed: twelve more days at sea](docs/route.jpg)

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
- **World: signs.** For each country and strait, how many kinds of independent sources show something at once: fighting, disaster alerts, travel warnings, internet, currency, interest rates, new laws, elections, satellites. The rules are fixed and written in `core/signals.js`. It counts, it does not predict.
- **World: conflict.** Every deadly event of the last month counted by the Uppsala Conflict Data Program, on the map, with twelve months for each country. Airspace warnings to airlines and food crises beside it.
- **World: law.** New texts from the US Federal Register and Congress, EUR-Lex, legislation.gov.uk and the UN Security Council, by theme: trade, sanctions, technology, energy, finance.
- **World: ahead.** Elections, central bank meetings, key figures, public holidays and laws about to start, with a calendar to subscribe to.
- **World: diary.** What happened each day, from Wikipedia editors, with sources. Go back to any day since 2010.
- **News.** Headlines about the same event become one story, ranked by how many outlets and countries carry it. See how each outlet puts it, filter by topic, country or language, or read the news map. “Under the radar” shows what American and British outlets do not carry. Each story shows who tells it: which parts of the world, and how many state-run outlets. “Told by one side” and “Silent at home” show what is missing. “Free to republish” keeps the outlets that publish under a Creative Commons licence, with the licence of each. Government news agencies are marked as state-run.
- **Compare.** *Has Jorf Lasfar changed since October?* Check the dates and the area, then get before and after images, a measured answer, a confidence level and a report to save.
- **Places.** Each has a daily refreshed reading, its history, a before/after slider and its images played in sequence. You can add your own.
- **Business: routes.** Distance and sailing time between 3,000 ports. Close Suez, Hormuz, Panama or another passage and see the detour, for your voyage and for the main trade lanes.
- **Business: tenders.** Open calls of the World Bank, the EU and UNDP, by country and words.
- **Business: sanctions.** Look a company, a person or a ship up in the lists of the US, EU, UK and UN at once. The search runs on your device.
- **Business: prices.** The US yield curve, central bank rates of 38 economies, geopolitical risk, policy uncertainty, dollar, oil, gas, metals, food, fertilizer, currencies with a converter, crypto.
- **Live.** Disaster alerts, satellites and the Space Station, ships a day through 20 straits, earthquakes, volcanoes, heat seen from space, rocket launches, space weather.
- **What is here.** Right-click any spot: weather, sea, air, known places, risks nearby, and its satellite images.
- **Countries.** Fifteen figures with IMF forecasts, travel advice, what it sells and to whom, who depends on it, its ports week by week, holidays, laws that name it, and its news. Follow a country and it appears on Today.
- **Alerts.** A notification when several outlets carry a story on a country or topic you follow. No account: what you follow stays on your device.
- **Take it with you.** A feed for every country and topic, calendars, links to share, an installable phone app, and [open data with a server for assistants](docs/DATA.md).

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

Everything runs in the browser. `core/` holds the shared logic: image reading, measurements, story grouping, search and fact checks. The same code runs in two GitHub Actions jobs that publish to GitHub Pages: `site.yml` twice a day (satellites and their pictures) and `fresh.yml` (news, laws, prices, disasters, dates), asked for every ten minutes and skipped while the data is under 25 minutes old. GitHub often starts scheduled runs late, so your browser also reads, every 12 minutes, the outlets that allow it. An open page picks up new data by itself. The page arrives with the top of the news inside, the app is kept on your device, and the pictures opened most are prepared in advance, so it opens fast. Large lists (sanctions, tenders, conflict events) are read only when you open them. Data is kept on the `data` branch. The frequent job switches itself on only while the repository is public, because that is when it is free.

```
npm test         # checks the measurements on synthetic scenes
npm run daily    # refreshes data/ on your computer (Node 22 or later)
```

To add a place, add a line to `data/trackers.json`. To add a news outlet, add a line to `scripts/sources.mjs`. Then open a pull request.

## Data and credits

Copernicus Sentinel-1 and Sentinel-2, through [Microsoft Planetary Computer](https://planetarycomputer.microsoft.com) · [Sentinel-2 cloudless](https://s2maps.eu) by EOX, contains modified Copernicus Sentinel data 2016, CC BY 4.0 · ESA WorldCover, CC BY 4.0 · NASA GIBS and EONET · USGS · [IMF PortWatch](https://portwatch.imf.org) · [CelesTrak](https://celestrak.org) · © OpenStreetMap contributors, ODbL. · NOAA · GDACS · World Bank · US EIA and IMF prices through FRED · [Open-Meteo](https://open-meteo.com) · [Exchange Rate API](https://www.exchangerate-api.com) · CoinGecko · The Space Devs · Wikipedia, CC BY-SA 4.0 · US Federal Register, govinfo, EUR-Lex, legislation.gov.uk (Open Government Licence), UN · Travel advice of the US Department of State and the Government of Canada · BIS policy rates · CEPII BACI, through the [OEC](https://oec.world) · UNHCR · WHO · [IODA](https://ioda.inetintel.cc.gatech.edu), Georgia Tech · [Manifold](https://manifold.markets) · [Nager.Date](https://date.nager.at) · [Geopolitical Risk Index](https://www.matteoiacoviello.com/gpr.htm) by Dario Caldara and Matteo Iacoviello · Global economic policy uncertainty by Baker, Bloom and Davis · Federal Reserve, ECB and ONS calendars · Armed violence: Uppsala Conflict Data Program, candidate events, CC BY 4.0 · FEWS NET · European Union Aviation Safety Agency · NASA FIRMS · Smithsonian Global Volcanism Program and USGS · [GeoCables](https://geocables.com), CC BY 4.0 · US Treasury · Consolidated Screening List (US), EU and UK sanctions lists (Open Government Licence), UN Security Council list · World Bank, TED (European Union) and UNDP procurement notices · Sea lanes: Oak Ridge National Laboratory, enriched by Eurostat and by [searoute-py](https://github.com/genthalili/searoute-py) (Apache 2.0), shortened here. Only headlines and links are kept, the articles stay with their publishers. The outlets are listed in `scripts/sources.mjs`. Each source keeps its own terms.

Bundled: MapLibre GL JS (BSD-3-Clause), satellite.js (MIT), Archivo (OFL 1.1), sea lanes and ports of searoute-py (Apache 2.0). Licences are in `web/vendor/`.

Marsad's own code is under the [MIT licence](LICENSE).
