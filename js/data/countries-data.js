// Static country tables. Add aliases or rename countries here.

// ISO 3166 numeric id (as used by world-atlas) followed by the 2-letter code, 5 characters per country.
export const ISO_NUMERIC = '716ZW894ZM887YE704VN862VE336VA548VU860UZ858UY583FM584MH580MP850VI316GU016AS630PR840US239GS086IO654SH612PN660AI238FK136KY060BM092VG796TC500MS832JE831GG833IM826GB784AE804UA800UG795TM792TR788TN780TT776TO768TG626TL764TH834TZ762TJ158TW760SY756CH752SE748SZ740SR728SS729SD144LK724ES410KR710ZA706SO090SB703SK705SI702SG694SL690SC688RS686SN682SA678ST674SM882WS670VC662LC659KN646RW643RU642RO634QA620PT616PL608PH604PE600PY598PG591PA585PW586PK512OM578NO408KP566NG562NE558NI554NZ570NU184CK528NL533AW531CW524NP520NR516NA508MZ504MA732EH499ME496MN498MD492MC484MX480MU478MR470MT466ML462MV458MY454MW450MG807MK442LU440LT438LI434LY430LR426LS422LB428LV418LA417KG414KW296KI404KE398KZ400JO392JP388JM380IT376IL275PS372IE368IQ364IR360ID356IN352IS348HU340HN332HT328GY624GW324GN320GT308GD300GR288GH276DE268GE270GM266GA250FR666PM876WF663MF652BL258PF540NC260TF248AX246FI242FJ231ET233EE232ER226GQ222SV818EG218EC214DO212DM262DJ304GL234FO208DK203CZ196CY192CU191HR384CI188CR180CD178CG174KM170CO156CN446MO344HK152CL148TD140CF132CV124CA120CM116KH104MM108BI854BF100BG096BN076BR072BW070BA068BO064BT204BJ084BZ056BE112BY052BB050BD048BH044BS031AZ040AT036AU334HM574NF051AM032AR028AG024AO020AD012DZ008AL004AF010AQ534SX';

// Sovereign states: only these can be picked as the secret country.
export const SOVEREIGN = new Set('AF AL DZ AD AO AG AR AM AU AT AZ BS BH BD BB BY BE BZ BJ BT BO BA BW BR BN BG BF BI CV KH CM CA CF TD CL CN CO KM CG CD CR CI HR CU CY CZ DK DJ DM DO EC EG SV GQ ER EE SZ ET FJ FI FR GA GM GE DE GH GR GD GT GN GW GY HT HN HU IS IN ID IR IQ IE IL IT JM JP JO KZ KE KI KP KR KW KG LA LV LB LS LR LY LI LT LU MG MW MY MV ML MT MH MR MU MX FM MD MC MN ME MA MZ MM NA NR NP NL NZ NI NE NG MK NO OM PK PW PA PG PY PE PH PL PT QA RO RU RW KN LC VC WS SM ST SA SN RS SC SL SG SK SI SB SO ZA SS ES LK SD SR SE CH SY TJ TZ TH TL TG TO TT TN TR TM TV UG UA AE GB US UY UZ VU VE VN YE ZM ZW VA PS XK TW'.split(' '));

// Display names that replace the browser's built-in English name.
export const NAME_OVERRIDES = { HK: 'Hong Kong', MO: 'Macao', PS: 'Palestine', US: 'United States', MM: 'Myanmar', NF: 'Norfolk Island', FK: 'Falkland Islands', CD: 'DR Congo', CG: 'Republic of the Congo', BA: 'Bosnia and Herzegovina', AG: 'Antigua and Barbuda', TT: 'Trinidad and Tobago', KN: 'Saint Kitts and Nevis', VC: 'Saint Vincent and the Grenadines', ST: 'São Tomé and Príncipe', HM: 'Heard and McDonald Islands', TC: 'Turks and Caicos Islands', WF: 'Wallis and Futuna', PM: 'Saint Pierre and Miquelon', SH: 'Saint Helena', LC: 'Saint Lucia', MF: 'Saint Martin', BL: 'Saint Barthélemy', GS: 'South Georgia and the South Sandwich Islands' };

// Extra names a player may type (lowercase, no accents, words separated by spaces).
export const ALIASES = {
  US: 'usa|us|america|united states of america', GB: 'uk|england|great britain|britain|scotland|wales',
  NL: 'holland', AE: 'uae|emirates', CZ: 'czech republic', MM: 'burma', SZ: 'swaziland',
  MK: 'macedonia', TL: 'east timor', BY: 'belorussia', VA: 'vatican|holy see', EH: 'western sahara', PS: 'palestinian territories',
  CD: 'drc|democratic republic of the congo|congo kinshasa|zaire', CG: 'congo brazzaville', BA: 'bosnia',
  CI: 'ivory coast|cote d ivoire', CV: 'cape verde', TR: 'turkey|turkiye', FM: 'micronesia', RU: 'russian federation'
};

// Map features without an ISO code: English map name -> [display name, 'alias|alias'].
export const CUSTOM_NAMES = {
  'Somaliland': ['Somaliland', ''], 'N. Cyprus': ['Northern Cyprus', 'turkish cyprus'],
  'Indian Ocean Ter.': ['Christmas Island and Cocos Islands', 'christmas island|cocos islands|cocos keeling islands'],
  'Siachen Glacier': ['Siachen Glacier', ''], 'Ashmore and Cartier Is.': ['Ashmore and Cartier Islands', '']
};

// Continent of every sovereign state (Transcontinental countries: Russia, Cyprus -> Europe; Turkey,
// Georgia, Armenia, Azerbaijan, Kazakhstan -> Asia; Central America and the Caribbean -> North America).
// Order here = order of the columns on screen.
export const CONTINENTS = {
  Europe: 'AL AD AT BY BE BA BG HR CY CZ DK EE FI FR DE GR HU IS IE IT XK LV LI LT LU MT MD MC ME NL MK NO PL PT RO RU SM RS SK SI ES SE CH UA GB VA',
  Asia: 'AF AM AZ BH BD BT BN KH CN GE IN ID IR IQ IL JP JO KZ KW KG LA LB MY MV MN MM NP KP OM PK PS PH QA SA SG KR LK SY TW TJ TH TL TR TM AE UZ VN YE',
  Africa: 'DZ AO BJ BW BF BI CV CM CF TD KM CG CD CI DJ EG GQ ER SZ ET GA GM GH GN GW KE LS LR LY MG MW ML MR MU MA MZ NA NE NG RW ST SN SC SL SO ZA SS SD TZ TG TN UG ZM ZW',
  'North America': 'AG BS BB BZ CA CR CU DM DO SV GD GT HT HN JM MX NI PA KN LC VC TT US',
  'South America': 'AR BO BR CL CO EC GY PY PE SR UY VE',
  Oceania: 'AU FJ KI MH FM NR NZ PW PG WS SB TO TV VU'
};

// Map areas that count as part of a country: they are coloured together with it, and the
// distance in "Find the country" includes them (as French Guiana already does for France).
// English map name -> ISO code of the country they belong to.
export const PART_OF = {
  'Greenland': 'DK',
  'Faeroe Is.': 'DK',
  'Somaliland': 'SO',
  'N. Cyprus': 'CY'
};
