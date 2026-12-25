// Country names as headlines write them: usual name, then other forms (English and French, adjectives included).
const LIST = `MAR:Morocco,Moroccan,Moroccans,Maroc,Marocain,Marocaine,Marocains,Rabat,Casablanca,Marrakech,Tangier,Tanger
DZA:Algeria,Algerian,Algérie,Algérien,Algérienne,Algiers|TUN:Tunisia,Tunisian,Tunisie,Tunisien,Tunisienne|LBY:Libya,Libyan,Libye|EGY:Egypt,Egyptian,Égypte,Égyptien,Cairo|MRT:Mauritania,Mauritanian,Mauritanie
SEN:Senegal,Senegalese,Sénégal,Sénégalais,Dakar|MLI:Mali,Malian,Bamako|NER:Niger,Niamey|NGA:Nigeria,Nigerian,Nigéria,Lagos,Abuja|GHA:Ghana,Ghanaian|CIV:Ivory Coast,Ivorian,Côte d'Ivoire,Abidjan|BFA:Burkina Faso|TCD:Chad,Chadian,Tchad|CMR:Cameroon,Cameroonian,Cameroun|GAB:Gabon|COD:DR Congo,DRC,Congolese,RDC,Kinshasa|RWA:Rwanda,Rwandan|UGA:Uganda,Ugandan,Ouganda|KEN:Kenya,Kenyan,Nairobi|TZA:Tanzania,Tanzanian,Tanzanie|ETH:Ethiopia,Ethiopian,Éthiopie|ERI:Eritrea|SOM:Somalia,Somali,Somalie,Mogadishu|SDN:Sudan,Sudanese,Soudan,Khartoum|SSD:South Sudan|DJI:Djibouti|MOZ:Mozambique|ZMB:Zambia,Zambian|ZWE:Zimbabwe|AGO:Angola,Angolan|NAM:Namibia|BWA:Botswana|ZAF:South Africa,South African,Afrique du Sud,Johannesburg|MDG:Madagascar|GIN:Guinea,Guinean,Guinée|SLE:Sierra Leone|LBR:Liberia
USA:United States,U.S.,US,USA,American,Americans,États-Unis,Américain,Américaine,Washington,Trump|CAN:Canada,Canadian,Ottawa|MEX:Mexico,Mexican,Mexique|CUB:Cuba,Cuban,Havana|HTI:Haiti,Haitian|DOM:Dominican Republic|GTM:Guatemala|HND:Honduras|SLV:El Salvador|NIC:Nicaragua|CRI:Costa Rica|PAN:Panama|COL:Colombia,Colombian,Colombie|VEN:Venezuela,Venezuelan|ECU:Ecuador,Ecuadorian|PER:Peru,Peruvian,Pérou|BOL:Bolivia,Bolivian|BRA:Brazil,Brazilian,Brésil|PRY:Paraguay|URY:Uruguay|ARG:Argentina,Argentine,Argentinian,Argentine|CHL:Chile,Chilean,Chili
GBR:United Kingdom,Britain,British,UK,U.K.,England,Scotland,Wales,London,Royaume-Uni,Britannique|IRL:Ireland,Irish,Irlande|FRA:France,French,Français,Française,Macron|ESP:Spain,Spanish,Espagne,Espagnol,Madrid|PRT:Portugal,Portuguese|ITA:Italy,Italian,Italie|DEU:Germany,German,Allemagne,Allemand,Berlin|NLD:Netherlands,Dutch,Pays-Bas,Amsterdam,Rotterdam|BEL:Belgium,Belgian,Belgique|LUX:Luxembourg|CHE:Switzerland,Swiss,Suisse|AUT:Austria,Austrian,Autriche|POL:Poland,Polish,Pologne|CZE:Czech Republic,Czech,Czechia|SVK:Slovakia|HUN:Hungary,Hungarian,Hongrie|ROU:Romania,Romanian,Roumanie|BGR:Bulgaria,Bulgarian|GRC:Greece,Greek,Grèce,Athens|TUR:Turkey,Türkiye,Turkish,Turquie,Istanbul,Ankara|UKR:Ukraine,Ukrainian,Ukrainien,Kyiv,Zelensky|RUS:Russia,Russian,Russie,Russe,Moscow,Kremlin,Putin,Poutine|BLR:Belarus,Belarusian|MDA:Moldova|SRB:Serbia,Serbian,Serbie|HRV:Croatia|BIH:Bosnia|XKX:Kosovo|ALB:Albania|NOR:Norway,Norwegian,Norvège|SWE:Sweden,Swedish,Suède|FIN:Finland,Finnish|DNK:Denmark,Danish,Danemark,Greenland|ISL:Iceland|EST:Estonia|LVA:Latvia|LTU:Lithuania
ISR:Israel,Israeli,Israelis,Israël,Israélien,Israélienne,Netanyahu|PSE:Palestine,Palestinian,Palestinians,Palestinien,Gaza,West Bank,Cisjordanie|LBN:Lebanon,Lebanese,Liban,Beirut,Hezbollah|SYR:Syria,Syrian,Syrie,Damascus|JOR:Jordan,Jordanian,Jordanie|IRQ:Iraq,Iraqi,Irak,Baghdad|IRN:Iran,Iranian,Iranien,Tehran|SAU:Saudi Arabia,Saudi,Arabie saoudite,Riyadh|YEM:Yemen,Yemeni,Houthi,Houthis|OMN:Oman,Omani|ARE:United Arab Emirates,UAE,Emirati,Émirats,Dubai,Abu Dhabi|QAT:Qatar,Qatari,Doha|BHR:Bahrain|KWT:Kuwait,Kuwaiti,Koweït
AFG:Afghanistan,Afghan,Taliban,Kabul|PAK:Pakistan,Pakistani,Islamabad,Karachi|IND:India,Indian,Inde,New Delhi,Mumbai,Modi|BGD:Bangladesh,Bangladeshi,Dhaka|LKA:Sri Lanka,Sri Lankan|NPL:Nepal|KAZ:Kazakhstan|UZB:Uzbekistan|AZE:Azerbaijan|ARM:Armenia,Armenian|CHN:China,Chinese,Chine,Chinois,Beijing,Shanghai,Hong Kong,Xi Jinping|TWN:Taiwan,Taiwanese|JPN:Japan,Japanese,Japon,Japonais,Tokyo|KOR:South Korea,South Korean,Corée du Sud,Seoul|PRK:North Korea,North Korean,Corée du Nord,Pyongyang|MNG:Mongolia|VNM:Vietnam,Vietnamese|THA:Thailand,Thai,Thaïlande,Bangkok|KHM:Cambodia,Cambodian|LAO:Laos|MMR:Myanmar|MYS:Malaysia,Malaysian|SGP:Singapore|IDN:Indonesia,Indonesian,Indonésie,Jakarta|PHL:Philippines,Philippine,Filipino,Manila|AUS:Australia,Australian,Australie,Sydney|NZL:New Zealand|PNG:Papua New Guinea|FJI:Fiji`;
export const COUNTRY = Object.fromEntries(LIST.split(/[|\n]/).map((row) => { const [code, names] = row.split(':'); return [code, names.split(',')]; }));
export const countryName = (code) => COUNTRY[code]?.[0];
// Places the World Bank list leaves out.
export const EXTRA = { TWN: [25.03, 121.56] };
const fold = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’`]/g, "'");
const SHORT = /^(US|U\.S\.|USA|UK|U\.K\.|UAE|DRC|RDC)$/;
const FORMS = Object.entries(COUNTRY).flatMap(([code, names]) => names.map((n) => ({ code, n: fold(n), re: new RegExp(`(?<![\\p{L}\\d.])${fold(n).replace(/[.]/g, '\\.')}(?![\\p{L}\\d])`, SHORT.test(n) ? 'u' : 'iu') })))
  .sort((a, b) => b.n.length - a.n.length);
// Longest names first, and each found name is removed, so "South Sudan" does not also count as Sudan.
export function findCountries(text) {
  let s = fold(text);
  const found = [];
  for (const { code, re } of FORMS) {
    if (!re.test(s)) continue;
    s = s.replace(new RegExp(re.source, `g${re.flags}`), ' # ');
    if (!found.includes(code)) found.push(code);
  }
  return found;
}
