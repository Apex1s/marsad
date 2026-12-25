// Every outlet read by Marsad: name | country | language | topic | public feed.
// Chosen to cover many countries and both public and private media. Add a line to add a source.
export const SOURCES = `BBC News|GBR|en|world|https://feeds.bbci.co.uk/news/world/rss.xml
The Guardian|GBR|en|world|https://www.theguardian.com/world/rss
Al Jazeera|QAT|en|world|https://www.aljazeera.com/xml/rss/all.xml
France 24|FRA|en|world|https://www.france24.com/en/rss
France 24 (fr)|FRA|fr|world|https://www.france24.com/fr/rss
RFI|FRA|en|world|https://www.rfi.fr/en/rss
RFI (fr)|FRA|fr|world|https://www.rfi.fr/fr/rss
Le Monde|FRA|en|world|https://www.lemonde.fr/en/international/rss_full.xml
Euronews|FRA|en|world|https://www.euronews.com/rss?level=theme&name=news
Deutsche Welle|DEU|en|world|https://rss.dw.com/rdf/rss-en-world
NPR|USA|en|world|https://feeds.npr.org/1004/rss.xml
UN News|UNO|en|world|https://news.un.org/feed/subscribe/en/news/all/rss.xml
ABC Australia|AUS|en|world|https://www.abc.net.au/news/feed/2942460/rss.xml
South China Morning Post|HKG|en|world|https://www.scmp.com/rss/91/feed
The Hindu|IND|en|world|https://www.thehindu.com/news/international/feeder/default.rss
The Japan Times|JPN|en|world|https://www.japantimes.co.jp/feed/
The Straits Times|SGP|en|world|https://www.straitstimes.com/news/world/rss.xml
AllAfrica|ZAF|en|world|https://allafrica.com/tools/headlines/rdf/latest/headlines.rdf
Middle East Eye|GBR|en|world|https://www.middleeasteye.net/rss
MercoPress|URY|en|world|https://en.mercopress.com/rss/
The Conversation|AUS|en|world|https://theconversation.com/global/articles.atom
Crisis Group|BEL|en|world|https://www.crisisgroup.org/rss.xml
Hespress|MAR|en|morocco|https://en.hespress.com/feed
Hespress (fr)|MAR|fr|morocco|https://fr.hespress.com/feed
CNBC|USA|en|business|https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=100727362
MarketWatch|USA|en|business|https://feeds.content.dowjones.io/public/rss/mw_topstories
European Central Bank|EUR|en|business|https://www.ecb.europa.eu/rss/press.html
US Federal Reserve|USA|en|business|https://www.federalreserve.gov/feeds/press_all.xml
World Trade Organization|UNO|en|business|https://www.wto.org/library/rss/latest_news_e.xml
CoinDesk|USA|en|business|https://www.coindesk.com/arc/outboundfeeds/rss/
OilPrice|GBR|en|energy|https://oilprice.com/rss/main
US Energy Information|USA|en|energy|https://www.eia.gov/rss/todayinenergy.xml
LNG Prime|HRV|en|energy|https://lngprime.com/feed/
World Oil|USA|en|energy|https://www.worldoil.com/rss?feed=news
pv magazine|DEU|en|energy|https://www.pv-magazine.com/feed/
Mining Technology|GBR|en|metals|https://www.mining-technology.com/feed/
The Northern Miner|CAN|en|metals|https://www.northernminer.com/feed/
Electrive|DEU|en|metals|https://www.electrive.com/feed/
Fertilizer Daily|USA|en|fertilizer|https://www.fertilizerdaily.com/feed/
gCaptain|USA|en|shipping|https://gcaptain.com/feed/
Splash247|SGP|en|shipping|https://splash247.com/feed/
Maritime Executive|USA|en|shipping|https://maritime-executive.com/articles.rss
Hellenic Shipping News|CYP|en|shipping|https://www.hellenicshippingnews.com/feed/
Container News|GRC|en|shipping|https://container-news.com/feed/
MIT Technology Review|USA|en|tech|https://www.technologyreview.com/feed/
Ars Technica|USA|en|tech|https://feeds.arstechnica.com/arstechnica/index
The Verge|USA|en|tech|https://www.theverge.com/rss/index.xml
Hacker News|USA|en|tech|https://hnrss.org/frontpage?points=150
Hugging Face|USA|en|tech|https://huggingface.co/blog/feed.xml
Data Center Dynamics|GBR|en|tech|https://www.datacenterdynamics.com/en/rss/
Data Center Knowledge|USA|en|tech|https://www.datacenterknowledge.com/rss.xml
Bleeping Computer|USA|en|security|https://www.bleepingcomputer.com/feed/
CISA|USA|en|security|https://www.cisa.gov/cybersecurity-advisories/all.xml
Krebs on Security|USA|en|security|https://krebsonsecurity.com/feed/
Nature|GBR|en|science|https://www.nature.com/nature.rss
ScienceDaily|USA|en|science|https://www.sciencedaily.com/rss/top/science.xml
Phys.org|GBR|en|science|https://phys.org/rss-feed/
NASA|USA|en|space|https://www.nasa.gov/feed/
NASA Earth Observatory|USA|en|space|https://earthobservatory.nasa.gov/feeds/earth-observatory.rss
SpaceNews|USA|en|space|https://spacenews.com/feed/
Mongabay|USA|en|climate|https://news.mongabay.com/feed/
Carbon Brief|GBR|en|climate|https://www.carbonbrief.org/feed/
Inside Climate News|USA|en|climate|https://insideclimatenews.org/feed/
WHO|UNO|en|health|https://www.who.int/rss-feeds/news-english.xml
ECDC|SWE|en|health|https://www.ecdc.europa.eu/en/taxonomy/term/1307/feed
ReliefWeb|UNO|en|aid|https://reliefweb.int/updates/rss.xml
BBC Football|GBR|en|sport|https://feeds.bbci.co.uk/sport/football/rss.xml
Lichess|FRA|en|sport|https://lichess.org/@/Lichess/blog.atom`.split('\n').map((l) => { const [site, from, lang, topic, url] = l.split('|'); return { site, from, lang, topic, url }; });
