# Open data and tools

Everything Marsad shows comes from plain files that anyone can read. No key and no account. They are allowed from any web page (CORS is open) and are renewed several times a day.

Base address: `https://apex1s.github.io/marsad/data/`

| File | What it holds |
|---|---|
| `news.json` | Stories, with every outlet that carries each one, its country, date and link. `side`: only told in one part of the world. `quiet`: no similar headline among the outlets read in the country concerned |
| `watch.json` | Signs by country and strait, travel advice, airspace warnings, food crises, new laws, central bank rates, dates ahead, sea cables, volcanoes, US yield curve |
| `world.json` | Prices, currencies, disaster alerts, ships a day through 20 straits, launches |
| `conflicts.json` | Deadly events of the last month counted (place, day, deaths, sides) and monthly totals by country |
| `tenders.json` | Open tenders of the World Bank, the EU and UNDP |
| `sanctions.json` | Names in the lists of the US, EU, UK and UN. About 4 MB |
| `countries.json`, `trade.json` | Key figures, what each country sells and buys, and with whom |
| `state.json` | Satellite readings of the watched places |
| `heat.json` | Heat seen from space in the last day: `[latitude, longitude, megawatts, points]` |
| `history.json` | The most covered stories of each day and the number of signs by country, kept for 400 days |

```
curl -s https://apex1s.github.io/marsad/data/tenders.json | jq '.list[] | select(.code == "MAR") | .title'
```

## Feeds

For a news reader, Slack, Teams, Discord or an automation tool.

- Top stories: `feeds/top.xml`
- One country, by its three-letter code: `feeds/MAR.xml`, `feeds/UKR.xml`
- One topic: `feeds/trade.xml`, `geopolitics`, `law`, `business`, `energy`, `metals`, `fertilizer`, `shipping`, `tech`, `climate`, `health`, `security`
- Unusual satellite readings and red disaster alerts: `alerts.xml`
- Calendars: `ahead.ics` (elections, central banks, key figures) and `launches.ics`

## Links

`#country=MAR`, `#place=jorf-lasfar`, `#tab=world` and `#route=Jorf Lasfar, Morocco~Paradip, India~bulk~suez` open the site at the right spot.

## From an assistant or an editor

`mcp.mjs` is a small server for any program that speaks the Model Context Protocol. It needs Node 22 and nothing else.

```json
{ "mcpServers": { "marsad": { "command": "node", "args": ["/path/to/marsad/mcp.mjs"] } } }
```

It answers: `top_stories`, `search_news`, `country`, `signs`, `sea_route`, `sanctions_check`, `tenders`, `prices`.

## Before you use it

Each source keeps its own terms; they are listed in the [README](../README.md#data-and-credits). Headlines and links only: the articles belong to their publishers. A sanctions check here is a first look, the official lists decide. Sea distances are not for navigation.
