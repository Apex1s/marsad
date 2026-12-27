// Every outlet read by Marsad: name | country | language | topic | public feed | marks.
// Marks: “state” is a government’s own news agency or channel. “open=…” is the licence the outlet states for its articles. “live” lets browsers read the feed directly.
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
Deutsche Welle|DEU|en|world|https://rss.dw.com/rdf/rss-en-world|live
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
The Conversation|AUS|en|world|https://theconversation.com/global/articles.atom|open=CC BY-ND 4.0
Crisis Group|BEL|en|world|https://www.crisisgroup.org/rss.xml
Hespress|MAR|en|morocco|https://en.hespress.com/feed|live
Hespress (fr)|MAR|fr|morocco|https://fr.hespress.com/feed|live
Foreign Policy|USA|en|geopolitics|https://foreignpolicy.com/feed/
The Diplomat|USA|en|geopolitics|https://thediplomat.com/feed/
War on the Rocks|USA|en|geopolitics|https://warontherocks.com/feed/
Chatham House|GBR|en|geopolitics|https://www.chathamhouse.org/path/whatsnew.xml
ECFR|DEU|en|geopolitics|https://ecfr.eu/feed/
Atlantic Council|USA|en|geopolitics|https://www.atlanticcouncil.org/feed/
RUSI|GBR|en|geopolitics|https://www.rusi.org/rss/latest-commentary.xml
Lowy Institute|AUS|en|geopolitics|https://www.lowyinstitute.org/the-interpreter/rss.xml
Bellingcat|NLD|en|geopolitics|https://www.bellingcat.com/feed/
Insight Crime|USA|en|geopolitics|https://insightcrime.org/feed/
Breaking Defense|USA|en|geopolitics|https://breakingdefense.com/feed/
Naval News|FRA|en|geopolitics|https://www.navalnews.com/feed/
IAEA|UNO|en|geopolitics|https://www.iaea.org/feeds/topnews
UN Security Council|UNO|en|geopolitics|https://press.un.org/en/rss.xml
Just Security|USA|en|law|https://www.justsecurity.org/feed/
EJIL Talk|GBR|en|law|https://www.ejiltalk.org/feed/
Opinio Juris|USA|en|law|https://opiniojuris.org/feed/
Verfassungsblog|DEU|en|law|https://verfassungsblog.de/feed/
SCOTUSblog|USA|en|law|https://www.scotusblog.com/feed/
International Criminal Court|UNO|en|law|https://www.icc-cpi.int/rss/news/all
Human Rights Watch|USA|en|law|https://www.hrw.org/rss/news
Amnesty International|GBR|en|law|https://www.amnesty.org/en/feed/
European Commission|EUR|en|law|https://ec.europa.eu/commission/presscorner/api/rss?language=en&pagesize=30|live
Council of the EU|EUR|en|law|https://www.consilium.europa.eu/en/rss/pressreleases.ashx
European Parliament|EUR|en|law|https://www.europarl.europa.eu/rss/doc/press-releases/en.xml
US Trade Representative|USA|en|trade|https://ustr.gov/rss.xml
FreightWaves|USA|en|trade|https://www.freightwaves.com/feed
The Loadstar|GBR|en|trade|https://theloadstar.com/feed/
Supply Chain Dive|USA|en|trade|https://www.supplychaindive.com/feeds/news/|live
SupplyChainBrain|USA|en|trade|https://www.supplychainbrain.com/rss/articles
World Grain|USA|en|trade|https://www.world-grain.com/rss/articles|live
Financial Times|GBR|en|business|https://www.ft.com/world?format=rss
Economic Times|IND|en|business|https://economictimes.indiatimes.com/rssfeedstopstories.cms
Bank of England|GBR|en|business|https://www.bankofengland.co.uk/rss/news
Bank of Japan|JPN|en|business|https://www.boj.or.jp/en/rss/whatsnew.xml
Central bank speeches, BIS|CHE|en|business|https://www.bis.org/doclist/cbspeeches.rss
VoxEU|GBR|en|business|https://cepr.org/rss/vox-content
Project Syndicate|CZE|en|business|https://www.project-syndicate.org/rss
New York Times|USA|en|world|https://rss.nytimes.com/services/xml/rss/nyt/World.xml|live
PBS|USA|en|world|https://www.pbs.org/newshour/feeds/rss/world
Global News|CAN|en|world|https://globalnews.ca/world/feed/
Semafor|USA|en|world|https://www.semafor.com/rss.xml
Mexico News Daily|MEX|en|world|https://mexiconewsdaily.com/feed/
Buenos Aires Times|ARG|en|world|https://www.batimes.com.ar/feed
Agencia Brasil|BRA|en|world|https://agenciabrasil.ebc.com.br/en/rss/ultimasnoticias/feed.xml|state
El Pais|ESP|en|world|https://feeds.elpais.com/mrss-s/pages/ep/site/english.elpais.com/portada|live
ANSA|ITA|en|world|https://www.ansa.it/english/news/english_nr_rss.xml
Irish Times|IRL|en|world|https://www.irishtimes.com/arc/outboundfeeds/feed-irish-news/
Notes from Poland|POL|en|world|https://notesfrompoland.com/feed/
Balkan Insight|SRB|en|world|https://balkaninsight.com/feed/
Euractiv|BEL|en|world|https://www.euractiv.com/feed/
EUobserver|BEL|en|world|https://euobserver.com/rss
Kyiv Independent|UKR|en|world|https://kyivindependent.com/news-archive/rss/
Ukrinform|UKR|en|world|https://www.ukrinform.net/rss/block-lastnews|state
The Moscow Times|NLD|en|world|https://www.themoscowtimes.com/rss/news
Meduza|LVA|en|world|https://meduza.io/rss/en/all
Anadolu|TUR|en|world|https://www.aa.com.tr/en/rss/default?cat=guncel|state
Daily Sabah|TUR|en|world|https://www.dailysabah.com/rssFeed/home-page
IRNA|IRN|en|world|https://en.irna.ir/rss|state
Tehran Times|IRN|en|world|https://www.tehrantimes.com/rss|state
Jerusalem Post|ISR|en|world|https://www.jpost.com/rss/rssfeedsfrontpage.aspx
Arab News|SAU|en|world|https://www.arabnews.com/rss.xml
The National|ARE|en|world|https://www.thenationalnews.com/arc/outboundfeeds/rss/?outputType=xml
CGTN|CHN|en|world|https://www.cgtn.com/subscribe/rss/section/world.xml|state
Asia Times|HKG|en|world|https://asiatimes.com/feed/
Yonhap|KOR|en|world|https://en.yna.co.kr/RSS/news.xml
Korea Herald|KOR|en|world|https://www.koreaherald.com/rss/newsAll
CNA|SGP|en|world|https://www.channelnewsasia.com/api/v1/rss-outbound-feed?_format=xml|live
Rappler|PHL|en|world|https://www.rappler.com/feed/|live
VnExpress|VNM|en|world|https://e.vnexpress.net/rss/news.rss
Antara|IDN|en|world|https://en.antaranews.com/rss/news.xml|state live
Dawn|PAK|en|world|https://www.dawn.com/feeds/home|live
Africanews|COG|en|world|https://www.africanews.com/feed/rss
The Africa Report|FRA|en|world|https://www.theafricareport.com/feed/
Premium Times|NGA|en|world|https://www.premiumtimesng.com/feed
Daily Maverick|ZAF|en|world|https://www.dailymaverick.co.za/dmrss/
TSA Algerie|DZA|fr|world|https://www.tsa-algerie.com/feed/
North Africa Post|MAR|en|morocco|https://northafricapost.com/feed
Le Matin|MAR|fr|morocco|https://lematin.ma/rssFeed/1|live
Le360|MAR|fr|morocco|https://fr.le360.ma/arc/outboundfeeds/rss/?outputType=xml
TelQuel|MAR|fr|morocco|https://telquel.ma/feed
La Vie eco|MAR|fr|morocco|https://www.lavieeco.com/feed/
LesEco|MAR|fr|morocco|https://leseco.ma/feed/
EcoActu|MAR|fr|morocco|https://ecoactu.ma/feed/
Rest of World|USA|en|tech|https://restofworld.org/feed/latest/
TechCrunch|USA|en|tech|https://techcrunch.com/feed/
The Register|GBR|en|tech|https://www.theregister.com/headlines.atom
The Record|USA|en|security|https://therecord.media/feed|live
Global Voices|NLD|en|world|https://globalvoices.org/feed/|open=CC BY 3.0
openDemocracy|GBR|en|geopolitics|https://www.opendemocracy.net/rss/|open=CC BY-NC 4.0
ProPublica|USA|en|law|https://www.propublica.org/feeds/propublica/main|open=CC BY-NC-ND 3.0
KFF Health News|USA|en|health|https://kffhealthnews.org/feed/|open=CC BY-NC-ND 4.0
360info|AUS|en|science|https://360info.org/feed/|open=CC BY 4.0
The Conversation Africa|ZAF|en|world|https://theconversation.com/africa/articles.atom|open=CC BY-ND 4.0
The Conversation (fr)|FRA|fr|world|https://theconversation.com/fr/articles.atom|open=CC BY-ND 4.0
Kremlin|RUS|en|geopolitics|http://en.kremlin.ru/events/president/news/feed|state open=CC BY 4.0
Pressenza|ITA|en|world|https://www.pressenza.com/feed/
Inter Press Service|ITA|en|world|https://www.ipsnews.net/feed/
Democracy Now|USA|en|world|https://www.democracynow.org/democracynow.rss
OCCRP|NLD|en|law|https://www.occrp.org/en/feed
ICIJ|USA|en|law|https://www.icij.org/feed/
Grist|USA|en|climate|https://grist.org/feed/
Dialogue Earth|GBR|en|climate|https://dialogue.earth/en/feed/
Social Europe|DEU|en|geopolitics|https://www.socialeurope.eu/feed
Le Monde (fr)|FRA|fr|world|https://www.lemonde.fr/international/rss_full.xml
Al-Monitor|USA|en|geopolitics|https://www.al-monitor.com/rss
The New Arab|GBR|en|world|https://www.newarab.com/rss
Asharq Al-Awsat|SAU|en|world|https://english.aawsat.com/feed|live
Haaretz|ISR|en|world|https://www.haaretz.com/srv/haaretz-latest-headlines
Enab Baladi|SYR|en|world|https://english.enabbaladi.net/feed/
Mehr News|IRN|en|world|https://en.mehrnews.com/rss|state
Libya Herald|LBY|en|world|https://libyaherald.com/feed/
Radio Dabanga|SDN|en|world|https://www.dabangasudan.org/en/all-news/feed
Khaama Press|AFG|en|world|https://www.khaama.com/feed/
Amu TV|AFG|en|world|https://amu.tv/feed/
Radio Okapi|COD|fr|world|https://www.radiookapi.net/feed
Actu Cameroun|CMR|fr|world|https://actucameroun.com/feed/
Seneweb|SEN|fr|world|https://www.seneweb.com/feed
Dakaractu|SEN|fr|world|https://www.dakaractu.com/xml/syndication.rss
Financial Afrik|SEN|fr|business|https://www.financialafrik.com/feed/
Capital FM|KEN|en|world|https://www.capitalfm.co.ke/news/feed/
The New Times|RWA|en|world|https://www.newtimes.co.rw/rssFeed/15
MyJoyOnline|GHA|en|world|https://www.myjoyonline.com/feed/
Aujourd’hui le Maroc|MAR|fr|morocco|https://aujourdhui.ma/feed
Challenge|MAR|fr|morocco|https://www.challenge.ma/feed/
Malay Mail|MYS|en|world|https://www.malaymail.com/feed/rss/world
The Irrawaddy|MMR|en|world|https://www.irrawaddy.com/feed
The Astana Times|KAZ|en|world|https://astanatimes.com/feed/
The Times of Central Asia|KGZ|en|world|https://timesca.com/feed/
OC Media|GEO|en|world|https://oc-media.org/feed/
Civil Georgia|GEO|en|world|https://civil.ge/feed
ERR News|EST|en|world|https://news.err.ee/rss|live
LRT|LTU|en|world|https://www.lrt.lt/en/news-in-english?rss
Ekathimerini|GRC|en|world|https://www.ekathimerini.com/infeeds/rss/nx-rss-feed.xml
Cyprus Mail|CYP|en|world|https://cyprus-mail.com/feed/
Romania Insider|ROU|en|world|https://www.romania-insider.com/feed
Jamaica Gleaner|JAM|en|world|https://jamaica-gleaner.com/feed/rss.xml
The Haitian Times|HTI|en|world|https://haitiantimes.com/feed/
The Tico Times|CRI|en|world|https://ticotimes.net/feed
Havana Times|CUB|en|world|https://havanatimes.org/feed/
Caracas Chronicles|VEN|en|world|https://www.caracaschronicles.com/feed/
RNZ Pacific|NZL|en|world|https://www.rnz.co.nz/rss/pacific.xml
CNBC|USA|en|business|https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=100727362|live
MarketWatch|USA|en|business|https://feeds.content.dowjones.io/public/rss/mw_topstories|live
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
Mongabay|USA|en|climate|https://news.mongabay.com/feed/|open=CC BY-ND 4.0
Carbon Brief|GBR|en|climate|https://www.carbonbrief.org/feed/|open=CC BY-NC-ND 4.0
Inside Climate News|USA|en|climate|https://insideclimatenews.org/feed/
WHO|UNO|en|health|https://www.who.int/rss-feeds/news-english.xml
ECDC|SWE|en|health|https://www.ecdc.europa.eu/en/taxonomy/term/1307/feed
ReliefWeb|UNO|en|aid|https://reliefweb.int/updates/rss.xml
BBC Football|GBR|en|sport|https://feeds.bbci.co.uk/sport/football/rss.xml
Lichess|FRA|en|sport|https://lichess.org/@/Lichess/blog.atom`.split('\n').map((l) => { const [site, from, lang, topic, url, marks = ''] = l.split('|'), open = /open=(.+?)(?= live|$)/.exec(marks)?.[1]; return { site, from, lang, topic, url, ...(/^state/.test(marks) ? { state: 1 } : {}), ...(open ? { open } : {}), ...(/live$/.test(marks) ? { live: 1 } : {}) }; });
